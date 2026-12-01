import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CommercialWorkflowService } from './commercial-workflow.service';
import { OpsUserRole, WorkflowCommandService } from '@prism/kernel/event-core';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';

function verifiedAdminActor(): ResolvedEventOpsActor {
  return {
    id: 'user_mara',
    role: OpsUserRole.PmcmAdmin,
    email: 'mara@pmcm.test',
    name: 'Mara Santos',
    explicit: true,
    verified: true,
  };
}
function createService() {
  const request = {
    id: 'qr_sample',
    eventId: 'evt_sample',
    accessToken: 'token-sample',
    status: 'open',
    dueDate: new Date('2026-01-01T00:00:00.000Z'),
    supplierName: 'Sonic Line Events',
    category: 'Technicals',
  };
  const event = {
    id: 'evt_sample',
    eventName: 'Ayala Tech Summit',
    clientName: 'Ana Reyes',
  };
  const quote = {
    id: 'quote_sample',
    requestId: 'qr_sample',
    eventId: 'evt_sample',
    supplierName: 'Sonic Line Events',
  };
  const prisma = {
    opsSupplierQuoteRequest: {
      findUnique: vi.fn(async () => request),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(request, data)),
    },
    opsEvent: {
      findUnique: vi.fn(async () => event),
    },
    opsSupplierQuote: {
      findFirst: vi.fn(async () => quote),
    },
  };
  const service = new CommercialWorkflowService(
    prisma as any,
    {} as any,
    {} as any,
    new WorkflowCommandService(),
    {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
  );
  return { service, prisma, request, event, quote };
}

describe('CommercialWorkflowService', () => {
  it.each([
    ['expired', { accessTokenExpiresAt: new Date('2000-01-01T00:00:00.000Z') }],
    ['revoked', { accessTokenRevokedAt: new Date('2026-01-01T00:00:00.000Z') }],
  ])('denies a %s quote link for viewing and for submitting or revising a quote', async (_label, window) => {
    const { service, request } = createService();
    Object.assign(request, window);

    await expect(service.getQuoteRequestByToken('token-sample')).rejects.toThrow('Quote request not found');
    await expect(service.submitSupplierQuoteByToken('token-sample', { amount: 50000 })).rejects.toThrow('Quote request not found');
    await expect(service.reviseSupplierQuoteByToken('token-sample', { amount: 60000 })).rejects.toThrow('Quote request not found');
  });

  it('loads quote request detail by token and expires overdue open requests', async () => {
    const { service, prisma, event, quote } = createService();

    const result = await service.getQuoteRequestByToken('token-sample');

    expect(result.event).toBe(event);
    expect(result.quote).toBe(quote);
    expect(result.request.status).toBe('expired');
    expect(prisma.opsSupplierQuoteRequest.update).toHaveBeenCalledWith({
      where: { id: 'qr_sample' },
      data: { status: 'expired' },
    });
  });

  it('creates requests for multiple suppliers with one bulk write and keeps supplier order', async () => {
    const suppliers = [
      { id: 'sup_a', name: 'Alpha', email: 'alpha@example.test', phone: '111', categoryId: 'cat_tech' },
      { id: 'sup_b', name: 'Bravo', email: 'bravo@example.test', phone: '222', categoryId: 'cat_tech' },
    ];
    const tx = {
      opsSupplierQuoteRound: {
        findFirst: vi.fn(async () => null),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...data, status: 'open' })),
      },
      opsSupplierQuoteRequest: {
        createManyAndReturn: vi.fn(async ({ data }: { data: Array<Record<string, unknown>> }) =>
          [...data].reverse().map((row) => ({ ...row, createdAt: new Date('2026-06-20T08:00:00.000Z') })),
        ),
      },
    };
    const prisma = {
      opsEvent: { findUnique: vi.fn(async () => ({ eventName: 'Summit', clientName: 'Client' })) },
      opsSupplierCategory: { findUnique: vi.fn(async () => ({ id: 'cat_tech', name: 'Technicals' })) },
      opsSupplier: { findMany: vi.fn(async () => suppliers) },
      opsSupplierQuoteRequest: { findMany: vi.fn(async () => []) },
      $transaction: vi.fn(async (callback: (value: unknown) => unknown) => callback(tx)),
    };
    const auditWriter = { write: vi.fn(async () => undefined) };
    const notificationOutboxWriter = { write: vi.fn(async () => undefined) };
    const service = new CommercialWorkflowService(
      prisma as never,
      auditWriter as never,
      notificationOutboxWriter as never,
      new WorkflowCommandService(),
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    const actor = verifiedAdminActor();
    const created = await service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech' }, actor);

    expect(tx.opsSupplierQuoteRequest.createManyAndReturn).toHaveBeenCalledTimes(1);
    expect(tx.opsSupplierQuoteRequest.createManyAndReturn.mock.calls[0][0].data).toHaveLength(2);
    expect(tx.opsSupplierQuoteRound.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ eventId: 'evt_1', categoryId: 'cat_tech', roundNumber: 1 }),
    });
    expect(created.map(({ supplierId }) => supplierId)).toEqual(['sup_a', 'sup_b']);
    expect(created[0].message).toBe('Client / Summit quote request.');
    expect(notificationOutboxWriter.write).toHaveBeenCalledTimes(4);
    expect(notificationOutboxWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: expect.any(String),
        message: expect.stringMatching(/^Quote request link: https:\/\/supplier\.example\.test\/quote-requests\/[A-Za-z0-9_-]+$/),
        idempotencyKey: expect.stringMatching(/^supplier-quote-request:qr_[^:]+:email$/),
      }),
      undefined,
    );
    expect(auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({
      eventId: 'evt_1',
      actor: actor.name,
      actorRole: actor.role,
      actorEmail: actor.email,
      metadata: expect.objectContaining({ actorId: actor.id }),
    }), undefined);

    // A confidential bid tells the supplier neither the client nor the event, whose name often carries the client's.
    const confidential = await service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech', confidentialBid: true }, actor);
    expect(confidential.map((request) => request.message)).toEqual([
      'Technicals quote request with event and client details hidden until selection.',
      'Technicals quote request with event and client details hidden until selection.',
    ]);
  });

  it('attributes manually entered supplier quotes to the verified PMCM actor', async () => {
    const actor = verifiedAdminActor();
    const auditWriter = { write: vi.fn(async () => undefined) };
    const notificationOutboxWriter = { write: vi.fn(async () => undefined) };
    const createdAt = new Date('2026-06-20T08:00:00.000Z');
    const quote = {
      id: 'quote_1',
      eventId: 'evt_1',
      requestId: null,
      supplierId: 'sup_1',
      categoryId: null,
      supplierName: 'Sonic Line Events',
      category: 'Technicals',
      amount: 1200,
      inclusions: [],
      paymentTerms: '',
      notes: '',
      acceptableMin: null,
      acceptableMax: null,
      outsideAcceptableRange: false,
      status: 'received',
      selectedAt: null,
      createdAt,
      updatedAt: createdAt,
    };
    const prisma = {
      opsEvent: { findUnique: vi.fn(async () => ({ id: 'evt_1' })) },
      opsSupplierCategory: { findUnique: vi.fn(async () => null) },
      opsSupplierQuote: { create: vi.fn(async () => quote) },
    };
    const service = new CommercialWorkflowService(
      prisma as never,
      auditWriter as never,
      notificationOutboxWriter as never,
      new WorkflowCommandService(),
      { resolveQuoteSupplier: vi.fn(async () => ({ id: 'sup_1', name: quote.supplierName, categoryId: null, category: { name: 'Technicals' } })) } as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    await service.addSupplierQuote('evt_1', { supplierId: 'sup_1', amount: 1200 }, actor);

    // A quote request id from another event is refused before anything is written.
    (prisma as Record<string, unknown>).opsSupplierQuoteRequest = { findFirst: vi.fn(async () => null) };
    await expect(service.addSupplierQuote('evt_1', { supplierId: 'sup_1', amount: 1200, requestId: 'qr_other_event' }, actor)).rejects.toThrow('Quote request not found for this event');
    expect(prisma.opsSupplierQuote.create).toHaveBeenCalledTimes(1);

    expect(auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({
      eventId: 'evt_1',
      actor: actor.name,
      actorRole: actor.role,
      actorEmail: actor.email,
      metadata: expect.objectContaining({ actorId: actor.id }),
    }), undefined);
  });

  it.each([
    ['with its category id', 'cat_tech'],
    ['without a category id, matched by category name', null],
  ])('selects one quote %s, closes only open requests in that category, and queues PMCM side effects', async (_name, selectedCategoryId) => {
    const quotes = [
      {
        id: 'quote_selected',
        eventId: 'evt_sample',
        requestId: 'qr_selected',
        supplierId: null,
        supplierName: 'Sonic Line Events',
        category: 'Technicals',
        categoryId: selectedCategoryId,
        amount: 180000,
        inclusions: ['LED wall', 'Sound system'],
        paymentTerms: '50% downpayment, 50% seven days before the event',
        status: 'received',
        createdAt: new Date('2026-06-20T08:00:00.000Z'),
        updatedAt: new Date('2026-06-20T08:00:00.000Z'),
      },
      {
        id: 'quote_other',
        eventId: 'evt_sample',
        requestId: 'qr_other',
        supplierId: null,
        supplierName: 'Backup AV',
        category: 'Technicals',
        categoryId: 'cat_tech',
        status: 'received',
        createdAt: new Date('2026-06-20T08:00:00.000Z'),
        updatedAt: new Date('2026-06-20T08:00:00.000Z'),
      },
    ];
    const quoteRequests = [
      { id: 'qr_selected', eventId: 'evt_sample', categoryId: 'cat_tech', category: 'Technicals', status: 'submitted' },
      { id: 'qr_other', eventId: 'evt_sample', categoryId: 'cat_tech', category: 'Technicals', status: 'submitted' },
      // Another category's booking, and this category's request that already expired, stay as they are.
      { id: 'qr_florals', eventId: 'evt_sample', categoryId: 'cat_florals', category: 'Florals', status: 'selected' },
      { id: 'qr_late', eventId: 'evt_sample', categoryId: 'cat_tech', category: 'Technicals', status: 'expired' },
    ];
    const prisma = {
      opsEvent: { findUnique: vi.fn(async () => ({ id: 'evt_sample', eventName: 'Summit', eventDate: new Date('2026-10-01T00:00:00.000Z') })) },
      opsSupplierSchedule: {
        findUnique: vi.fn(async () => ({
          ingressAt: new Date('2026-09-30T22:00:00.000Z'),
          egressAt: new Date('2026-10-01T14:00:00.000Z'),
          location: 'Loading dock B',
        })),
      },
      opsSupplierQuote: {
        findUnique: vi.fn(async ({ where }) => quotes.find((quote) => quote.id === where.id) ?? null),
        findMany: vi.fn(async ({ where }) => quotes
          .filter((quote) => quote.eventId === where.eventId && quote.category === 'Technicals' && quote.id !== where.id.not)
          .map((quote) => ({ id: quote.id, supplierId: quote.supplierId, supplierName: quote.supplierName }))),
        updateMany: vi.fn(async ({ where, data }) => {
          for (const quote of quotes) {
            if (quote.eventId === where.eventId && quote.category === where.category && quote.id !== where.id.not) {
              Object.assign(quote, data);
            }
          }
          return { count: 1 };
        }),
        update: vi.fn(async ({ where, data }) => {
          const quote = quotes.find((item) => item.id === where.id)!;
          Object.assign(quote, data);
          return quote;
        }),
      },
      opsSupplierQuoteRequest: {
        update: vi.fn(async ({ where, data }) => {
          const request = quoteRequests.find((item) => item.id === where.id)!;
          Object.assign(request, data);
          return request;
        }),
        updateMany: vi.fn(async ({ where, data }) => {
          for (const request of quoteRequests) {
            const inCategory = where.categoryId !== undefined ? request.categoryId === where.categoryId : request.category === where.category;
            if (request.eventId === where.eventId && inCategory && request.id !== where.id.not && !where.status?.notIn?.includes(request.status)) {
              Object.assign(request, data);
            }
          }
          return { count: 1 };
        }),
      },
      opsSupplierAvailability: {
        findUnique: vi.fn(async () => null),
      },
      $transaction: vi.fn(async (callback) => callback(prisma)),
    };
    const auditWriter = { write: vi.fn(async () => undefined) };
    const notificationOutboxWriter = { write: vi.fn(async () => undefined) };
    const service = new CommercialWorkflowService(
      prisma as any,
      auditWriter as any,
      notificationOutboxWriter as any,
      new WorkflowCommandService(),
      { resolveQuoteSupplier: vi.fn() } as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    const actor = verifiedAdminActor();
    const selected = await service.selectSupplierQuote('evt_sample', 'quote_selected', actor);

    expect(selected.status).toBe('selected');
    expect(quotes.find((quote) => quote.id === 'quote_other')?.status).toBe('not_selected');
    expect(quoteRequests.find((request) => request.id === 'qr_selected')?.status).toBe('selected');
    expect(quoteRequests.find((request) => request.id === 'qr_other')?.status).toBe('closed');
    expect(quoteRequests.find((request) => request.id === 'qr_florals')?.status).toBe('selected');
    expect(quoteRequests.find((request) => request.id === 'qr_late')?.status).toBe('expired');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'evt_sample',
        actor: actor.name,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'Selected supplier quote: Sonic Line Events',
        affectedType: 'supplier_quote',
        metadata: expect.objectContaining({ actorId: actor.id }),
      }),
      undefined,
    );
    expect(notificationOutboxWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'evt_sample',
        recipient: 'Sonic Line Events',
        message: expect.stringMatching(/Summit on 2026-10-01.*LED wall; Sound system.*Loading dock B.*PHP 180,000.*50% downpayment/),
        idempotencyKey: 'supplier-quote-result:quote_selected:selected',
      }),
      undefined,
    );
    expect(notificationOutboxWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'evt_sample',
        recipient: 'Backup AV',
        message: 'PMCM selected another supplier for this event. Thank you for submitting a quote.',
        idempotencyKey: 'supplier-quote-result:quote_selected:quote_other:not-selected',
      }),
      undefined,
    );
  });

  it('refuses to select a bid that was released by an earlier selection and changes nothing', async () => {
    const releasedQuote = { id: 'quote_released', eventId: 'evt_sample', requestId: 'qr_released', category: 'Technicals', categoryId: 'cat_tech', status: 'not_selected' };
    const prisma = {
      opsEvent: { findUnique: vi.fn(async () => ({ id: 'evt_sample' })) },
      opsSupplierQuote: {
        findUnique: vi.fn(async () => releasedQuote),
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(),
        update: vi.fn(),
      },
      opsSupplierQuoteRequest: { update: vi.fn(), updateMany: vi.fn() },
      $transaction: vi.fn(),
    };
    const service = new CommercialWorkflowService(
      prisma as any, { write: vi.fn() } as any, { write: vi.fn() } as any, new WorkflowCommandService(), {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    await expect(service.selectSupplierQuote('evt_sample', 'quote_released', verifiedAdminActor())).rejects.toMatchObject({
      status: 400,
      message: expect.stringMatching(/^This bid was released/),
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.opsSupplierQuote.update).not.toHaveBeenCalled();
  });

  it('rejects a quote request whose deadline has already passed and creates nothing', async () => {
    const prisma = {
      opsEvent: { findUnique: vi.fn(async () => ({ eventName: 'Summit', clientName: 'Client' })) },
      opsSupplierCategory: { findUnique: vi.fn(async () => ({ id: 'cat_tech', name: 'Technicals' })) },
      opsSupplier: { findMany: vi.fn(async () => [{ id: 'sup_a', name: 'Alpha', categoryId: 'cat_tech' }]) },
      opsSupplierQuoteRequest: { findMany: vi.fn(async () => []) },
      $transaction: vi.fn(),
    };
    const service = new CommercialWorkflowService(
      prisma as any, { write: vi.fn() } as any, { write: vi.fn() } as any, new WorkflowCommandService(), {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    await expect(
      service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech', deadline: '2020-01-01' }, verifiedAdminActor()),
    ).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/deadline is in the past/i) });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['missing actor', undefined],
    ['unverified actor', { ...verifiedAdminActor(), verified: false }],
    ['actor without an ID', { ...verifiedAdminActor(), id: ' ' }],
    ['PMCM actor without an email', { ...verifiedAdminActor(), email: ' ' }],
    ['non-admin actor', { ...verifiedAdminActor(), role: OpsUserRole.Client }],
  ])('rejects commercial quote and availability writes for a %s before database access', async (_label, actor) => {
    const prisma = {
      opsEvent: { findUnique: vi.fn() },
      opsSupplierCategory: { findUnique: vi.fn() },
      opsSupplier: { findMany: vi.fn() },
      opsSupplierQuoteRequest: { findMany: vi.fn() },
      opsSupplierQuote: { findUnique: vi.fn() },
      opsSupplierAvailability: { upsert: vi.fn() },
      $transaction: vi.fn(),
    };
    const service = new CommercialWorkflowService(
      prisma as never,
      {} as never,
      {} as never,
      new WorkflowCommandService(),
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    await expect(service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech' }, actor as never)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.addSupplierQuote('evt_1', { supplierName: 'Sonic Line Events', category: 'Technicals' }, actor as never)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.selectSupplierQuote('evt_1', 'quote_1', actor as never)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.setSupplierAvailability('sup_1', { availableOn: '2026-10-01', capacity: 1 }, actor as never)).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.opsEvent.findUnique).not.toHaveBeenCalled();
    expect(prisma.opsSupplierCategory.findUnique).not.toHaveBeenCalled();
    expect(prisma.opsSupplier.findMany).not.toHaveBeenCalled();
    expect(prisma.opsSupplierQuoteRequest.findMany).not.toHaveBeenCalled();
    expect(prisma.opsSupplierQuote.findUnique).not.toHaveBeenCalled();
    expect(prisma.opsSupplierAvailability.upsert).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('records the verified supplier availability actor ID and role in the audit', async () => {
    const actor = verifiedAdminActor();
    const result = { id: 'availability_1' };
    const tx = { opsSupplierAvailability: { upsert: vi.fn(async () => result) } };
    const prisma = { $transaction: vi.fn(async (callback: (value: unknown) => unknown) => callback(tx)) };
    const auditWriter = { write: vi.fn(async () => undefined) };
    const service = new CommercialWorkflowService(
      prisma as never,
      auditWriter as never,
      {} as never,
      new WorkflowCommandService(),
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    await service.setSupplierAvailability('sup_1', { availableOn: '2026-10-01', capacity: 2 }, actor);

    expect(auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({
      actor: actor.name,
      actorRole: actor.role,
      actorEmail: actor.email,
      metadata: expect.objectContaining({ actorId: actor.id }),
    }), expect.objectContaining({ prisma: tx, actorId: actor.id }));
  });

  it('records a verified system actor without inventing a personal email', async () => {
    const actor = { ...verifiedAdminActor(), id: 'system:commercial', name: 'Commercial System', role: OpsUserRole.System, email: undefined };
    const tx = { opsSupplierAvailability: { upsert: vi.fn(async () => ({ id: 'availability_2' })) } };
    const prisma = { $transaction: vi.fn(async (callback: (value: unknown) => unknown) => callback(tx)) };
    const auditWriter = { write: vi.fn(async () => undefined) };
    const service = new CommercialWorkflowService(
      prisma as never,
      auditWriter as never,
      {} as never,
      new WorkflowCommandService(),
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
    );

    await service.setSupplierAvailability('sup_1', { availableOn: '2026-10-01', capacity: 2 }, actor);

    expect(auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({
      actor: actor.name,
      actorRole: OpsUserRole.System,
      actorEmail: undefined,
      metadata: expect.objectContaining({ actorId: actor.id }),
    }), expect.objectContaining({ actorId: actor.id }));
  });
});

type RevisionCapQuote = {
  id: string;
  eventId: string;
  requestId: string;
  supplierId: string | null;
  categoryId: string | null;
  supplierName: string;
  category: string;
  inclusions: string[];
  paymentTerms: string;
  notes: string;
  outsideAcceptableRange: boolean;
  status: string;
  revisionNumber: number;
  amount: number;
  acceptableMin: number | null;
  acceptableMax: number | null;
  selectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Builds a token-portal scenario for the AC4 revision cap.
 *
 * Pass `null` to model a request that has no quote row yet (first submission);
 * pass a number to model an existing quote already at that revisionNumber.
 */
function createRevisionCapScenario(revisionNumber: number | null) {
  const request = {
    id: 'qr_sample',
    eventId: 'evt_sample',
    accessToken: 'token-sample',
    status: revisionNumber === null ? 'open' : 'revised',
    dueDate: null as Date | null,
    categoryId: null,
    supplierId: null,
    supplierName: 'Sonic Line Events',
    category: 'Technicals',
  };
  const quote: RevisionCapQuote | null =
    revisionNumber === null
      ? null
      : {
          id: 'quote_sample',
          requestId: 'qr_sample',
          status: 'revised',
          revisionNumber,
          amount: 50000,
          acceptableMin: null,
          acceptableMax: null,
          eventId: 'evt_sample',
          supplierId: 'sup_sample',
          categoryId: 'cat_sample',
          supplierName: 'Sample Supplier',
          category: 'Technicals',
          inclusions: [],
          paymentTerms: '',
          notes: '',
          outsideAcceptableRange: false,
          selectedAt: null,
          createdAt: new Date('2026-06-20T08:00:00.000Z'),
          updatedAt: new Date('2026-06-20T08:00:00.000Z'),
        };
  const created: Record<string, unknown>[] = [];
  const versions: Array<Record<string, unknown> & { id: string; versionNumber: number; amount: number }> = [];
  const prisma = {
    opsSupplierQuoteVersion: {
      createMany: vi.fn(async ({ data }: { data: Array<Record<string, unknown> & { id: string; versionNumber: number; amount: number }>; skipDuplicates?: boolean }) => {
        const fresh = data.filter((row) => !versions.some((existing) => existing.id === row.id));
        versions.push(...fresh.map((row) => ({ ...row })));
        return { count: fresh.length };
      }),
    },
    opsSupplierQuoteRequest: {
      // Each read is a snapshot, as Prisma returns: a later write to the row does not change what a caller already read.
      findUnique: vi.fn(async () => ({ ...request })),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(request, data)),
      // Like Postgres under a row lock: the status predicate is checked against the committed row at write time.
      updateMany: vi.fn(async ({ where, data }: { where: { status?: string }; data: Record<string, unknown> }) => {
        if (where.status !== undefined && where.status !== request.status) return { count: 0 };
        Object.assign(request, data);
        return { count: 1 };
      }),
    },
    opsSupplierQuote: {
      // A read is a snapshot, so a caller keeps the version number it read even after another caller revises the row.
      findFirst: vi.fn(async () => (quote ? { ...quote } : null) ?? (created[0] as unknown as RevisionCapQuote | undefined) ?? null),
      // Mirrors Prisma updateMany: the `where` predicate is re-evaluated at write
      // time, so a caller holding a stale version number matches zero rows. This
      // is what makes the concurrency assertion below meaningful.
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { revisionNumber?: number; status?: { notIn: string[] } };
          data: Record<string, unknown> & { revisionNumber?: { increment: number } };
        }) => {
          if (!quote) return { count: 0 };
          if (where.status?.notIn.includes(quote.status)) return { count: 0 };
          if (where.revisionNumber !== undefined && quote.revisionNumber !== where.revisionNumber) return { count: 0 };
          const { revisionNumber: bump, ...rest } = data;
          Object.assign(quote, rest);
          if (bump?.increment) quote.revisionNumber += bump.increment;
          return { count: 1 };
        },
      ),
      findUniqueOrThrow: vi.fn(async () => quote),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const timestamp = new Date('2026-06-20T08:00:00.000Z');
        const row = { ...data, createdAt: timestamp, updatedAt: timestamp };
        created.push(row);
        return row;
      }),
    },
    $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(prisma)),
  };
  const auditWriter = { write: vi.fn(async () => undefined) };
  const notificationOutboxWriter = { write: vi.fn(async () => undefined) };
  const service = new CommercialWorkflowService(
    prisma as any,
    auditWriter as any,
    notificationOutboxWriter as any,
    new WorkflowCommandService(),
    {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
  );
  return { service, prisma, request, quote, created, versions };
}

describe('CommercialWorkflowService quote revisions (UAT 8.5: no cap, every version kept)', () => {
  it('does not revise a quote locked by selection after request validation', async () => {
    const { service, prisma, quote } = createRevisionCapScenario(1);
    prisma.$transaction.mockImplementationOnce(async (callback) => {
      if (quote) quote.status = 'selected';
      return callback(prisma);
    });
    await expect(service.reviseSupplierQuoteByToken('token-sample', { amount: 60000 })).rejects.toThrow();
    expect(quote?.status).toBe('selected');
    expect(quote?.revisionNumber).toBe(1);
    expect(prisma.opsSupplierQuoteRequest.update).not.toHaveBeenCalled();
  });

  it('allows a first submission when no quote row exists yet, and stores it as version 1', async () => {
    const { service, prisma, created, request, versions } = createRevisionCapScenario(null);

    const result = await service.submitSupplierQuoteByToken('token-sample', { amount: 50000 });

    expect(prisma.opsSupplierQuote.create).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(1);
    expect(created[0].revisionNumber).toBe(1);
    expect(result.revisionNumber).toBe(1);
    expect(request.status).toBe('submitted');
    expect(versions.map((version) => [version.versionNumber, version.amount])).toEqual([[1, 50000]]);
  });

  it('saves a third and fourth revision as v3 and v4 with v1 and v2 intact', async () => {
    const { service, quote, versions } = createRevisionCapScenario(1);

    expect((await service.reviseSupplierQuoteByToken('token-sample', { amount: 48000 })).revisionNumber).toBe(2);
    expect((await service.reviseSupplierQuoteByToken('token-sample', { amount: 46000 })).revisionNumber).toBe(3);
    expect((await service.submitSupplierQuoteByToken('token-sample', { amount: 45000 })).revisionNumber).toBe(4);

    expect(quote?.revisionNumber).toBe(4);
    expect(quote?.amount).toBe(45000);
    expect(versions.map((version) => [version.versionNumber, version.amount])).toEqual([[1, 50000], [2, 48000], [3, 46000], [4, 45000]]);
  });

  it('still allows the first revision when revisionNumber is 1', async () => {
    const { service, quote } = createRevisionCapScenario(1);

    const result = await service.reviseSupplierQuoteByToken('token-sample', { amount: 60000 });

    expect(result.revisionNumber).toBe(2);
    expect(quote?.revisionNumber).toBe(2);
  });

  it('accepts only one of two concurrent revisions instead of letting the loser overwrite', async () => {
    const { service, prisma, quote } = createRevisionCapScenario(1);

    const outcomes = await Promise.allSettled([
      service.reviseSupplierQuoteByToken('token-sample', { amount: 60000 }),
      service.reviseSupplierQuoteByToken('token-sample', { amount: 70000 }),
    ]);

    const rejected = outcomes.filter((o) => o.status === 'rejected');
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(quote?.revisionNumber).toBe(2);

    // Both callers cleared the validateState guard on a stale read (each saw
    // revisionNumber 1), so both reached the write. Proving updateMany ran twice
    // is what shows the compare-and-swap — not the earlier guard — rejected the
    // loser; without it this test would pass even with a plain update().
    expect(prisma.opsSupplierQuote.updateMany).toHaveBeenCalledTimes(2);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      message: 'This quote changed while you were revising it. Refresh to see the latest version, then revise again.',
    });
  });

  it('treats an identical resend as a replay that consumes no revision and has no side effects', async () => {
    const { service, prisma, quote } = createRevisionCapScenario(1);
    const body = { amount: 50000, inclusions: [], paymentTerms: '', notes: '' };

    const viaSubmit = await service.submitSupplierQuoteByToken('token-sample', body);
    const viaRevise = await service.reviseSupplierQuoteByToken('token-sample', { amount: 50000 });

    expect(viaSubmit.revisionNumber).toBe(1);
    expect(viaRevise.revisionNumber).toBe(1);
    expect(quote?.revisionNumber).toBe(1);
    expect(prisma.opsSupplierQuote.updateMany).not.toHaveBeenCalled();
    expect(prisma.opsSupplierQuote.create).not.toHaveBeenCalled();
  });

  it('saves no version for a retried identical submit, and a later real change becomes the next version', async () => {
    const { service, quote } = createRevisionCapScenario(1);
    if (quote) Object.assign(quote, { inclusions: ['6 kiosks'], paymentTerms: '30% down', notes: 'first offer' });
    const first = { amount: 50000, inclusions: ['6 kiosks'], paymentTerms: '30% down', notes: 'first offer' };

    expect((await service.submitSupplierQuoteByToken('token-sample', first)).revisionNumber).toBe(1);
    expect((await service.submitSupplierQuoteByToken('token-sample', first)).revisionNumber).toBe(1);

    const revised = await service.reviseSupplierQuoteByToken('token-sample', { amount: 48000 });
    expect(revised.revisionNumber).toBe(2);
    // Re-sending the revised content is still a replay; a different body is the next version.
    expect((await service.reviseSupplierQuoteByToken('token-sample', { amount: 48000 })).revisionNumber).toBe(2);
    expect((await service.reviseSupplierQuoteByToken('token-sample', { amount: 47000 })).revisionNumber).toBe(3);
    expect(quote?.revisionNumber).toBe(3);
  });

  it('rejects revise when the quote is already selected or locked', async () => {
    const { service, quote } = createRevisionCapScenario(1);
    if (quote) quote.status = 'selected';

    await expect(service.reviseSupplierQuoteByToken('token-sample', { amount: 60000 })).rejects.toThrow(
      'Supplier quote is already locked',
    );
    expect(quote?.revisionNumber).toBe(1);
  });

  it('refuses a real revision once the deadline has passed, while a retried identical send still replays', async () => {
    const { service, quote, request } = createRevisionCapScenario(1);
    request.dueDate = new Date(Date.now() - 2 * 24 * 60 * 60_000);

    await expect(service.reviseSupplierQuoteByToken('token-sample', { amount: 60000 })).rejects.toThrow('The quote deadline has passed');
    expect(quote?.revisionNumber).toBe(1);
    await expect(service.reviseSupplierQuoteByToken('token-sample', { amount: 50000 })).resolves.toMatchObject({ revisionNumber: 1 });
  });

  it('creates one quote when the same first submission arrives twice at once, and refuses a different second one', async () => {
    const same = createRevisionCapScenario(null);
    const body = { amount: 50000, inclusions: ['6 kiosks'], paymentTerms: '', notes: '' };
    const [first, second] = await Promise.all([
      same.service.submitSupplierQuoteByToken('token-sample', body),
      same.service.submitSupplierQuoteByToken('token-sample', body),
    ]);
    expect(same.created).toHaveLength(1);
    expect(second.id).toBe(first.id);
    // Both passed the no-quote-yet check; the claim on the request, not that read, kept the second from creating one.
    expect(same.prisma.opsSupplierQuoteRequest.updateMany).toHaveBeenCalledTimes(2);

    const different = createRevisionCapScenario(null);
    const outcomes = await Promise.allSettled([
      different.service.submitSupplierQuoteByToken('token-sample', { amount: 50000 }),
      different.service.submitSupplierQuoteByToken('token-sample', { amount: 45000 }),
    ]);
    expect(different.created).toHaveLength(1);
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((outcomes.find((outcome) => outcome.status === 'rejected') as PromiseRejectedResult).reason.message).toMatch(/already sent for this request/);
  });
});

