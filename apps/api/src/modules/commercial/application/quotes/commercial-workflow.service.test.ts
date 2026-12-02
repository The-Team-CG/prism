import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CommercialWorkflowService } from './commercial-workflow.service';
import { OpsUserRole, WorkflowCommandService } from '@prism/kernel/event-core';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';

const noInvitations = { provision: async () => ({ outcome: 'existing_account' as const }) };

const noSupplierAccounts = { findApprovedRoleByEmail: async () => null };

const noQuoteFiles = { describeEventLibraryFiles: async () => new Map(), readEventLibraryFile: async () => null };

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
function createService(quoteFiles: object = noQuoteFiles, roundFileIds: string[] = []) {
  const request = {
    id: 'qr_sample',
    roundId: roundFileIds.length ? 'round_sample' : null,
    eventId: 'evt_sample',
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
    opsSupplierQuoteRound: {
      findUnique: vi.fn(async () => ({ fileObjectIds: roundFileIds })),
    },
  };
  const service = new CommercialWorkflowService(
    prisma as any,
    {} as any,
    {} as any,
    new WorkflowCommandService(),
    {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, quoteFiles as never, noSupplierAccounts as never, noInvitations as never,
  );
  return { service, prisma, request, event, quote };
}

describe('CommercialWorkflowService', () => {
  it('closes an open request whose deadline passed when the supplier tries to quote on it', async () => {
    const { service, prisma } = createService();

    await expect(service.submitSupplierQuote('qr_sample', { amount: 50000 })).rejects.toThrow('Quote request is already closed');
    expect(prisma.opsSupplierQuoteRequest.update).toHaveBeenCalledWith({
      where: { id: 'qr_sample' },
      data: { status: 'expired' },
    });
  });

  it('gives the supplier the files PMCM attached to their request, and only those (UAT PRO-4)', async () => {
    const brief = { id: 'file_brief', fileName: 'Stage plan.pdf', contentType: 'application/pdf', byteSize: 2048 };
    const quoteFiles = {
      describeEventLibraryFiles: vi.fn(async (_eventId: string, ids: string[]) => new Map(ids.filter((id) => id === brief.id).map((id) => [id, brief]))),
      readEventLibraryFile: vi.fn(async () => ({ file: brief, bytes: new Uint8Array([1, 2, 3]) })),
    };
    // A second id on the round that PMCM has since removed from the event's files is left out.
    const { service, request } = createService(quoteFiles, ['file_brief', 'file_removed']);

    expect(await service.quoteRequestFiles(request as never)).toEqual([brief]);
    await expect(service.readQuoteRequestFile(request as never, 'file_brief')).resolves.toMatchObject({ file: brief });
    expect(quoteFiles.readEventLibraryFile).toHaveBeenCalledWith('evt_sample', 'file_brief');
    // Any other file of the event stays out of reach, even on the supplier's own request.
    await expect(service.readQuoteRequestFile(request as never, 'file_contract')).rejects.toThrow('File not found');
    expect(quoteFiles.readEventLibraryFile).toHaveBeenCalledOnce();
  });

  it('creates requests for multiple suppliers with one bulk write and keeps supplier order', async () => {
    const suppliers = [
      { id: 'sup_a', name: 'Alpha', contactName: 'Ana', email: 'alpha@example.test', phone: '111', categoryId: 'cat_tech' },
      { id: 'sup_b', name: 'Bravo', contactName: '', email: 'bravo@example.test', phone: '222', categoryId: 'cat_tech' },
    ];
    const invitations = { provision: vi.fn(async () => ({ outcome: 'invited' as const, sentAt: '', expiresAt: '' })) };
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
    const libraryFiles = { ...noQuoteFiles, describeEventLibraryFiles: async (_eventId: string, ids: string[]) => new Map(ids.filter((id) => id === 'file_brief').map((id) => [id, {}])) };
    const service = new CommercialWorkflowService(
      prisma as never,
      auditWriter as never,
      notificationOutboxWriter as never,
      new WorkflowCommandService(),
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, libraryFiles as never,
      // Alpha signs in to the supplier portal; Bravo has no account.
      { findApprovedRoleByEmail: async (email: string) => (email === 'alpha@example.test' ? 'supplier' : null) } as never, invitations as never,
    );

    const actor = verifiedAdminActor();
    const created = await service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech' }, actor);

    expect(tx.opsSupplierQuoteRequest.createManyAndReturn).toHaveBeenCalledTimes(1);
    expect(tx.opsSupplierQuoteRequest.createManyAndReturn.mock.calls[0][0].data).toHaveLength(2);
    expect(tx.opsSupplierQuoteRound.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ eventId: 'evt_1', categoryId: 'cat_tech', roundNumber: 1 }),
    });
    expect(created.map(({ supplierId }) => supplierId)).toEqual(['sup_a', 'sup_b']);
    // No note from PMCM, so the supplier sees none (the event and category already head their page).
    expect(created[0].message).toBe('');
    expect(notificationOutboxWriter.write).toHaveBeenCalledTimes(4);
    const notice = (recipient: string) => (notificationOutboxWriter.write.mock.calls as unknown as Array<[{ recipient: string; message: string; idempotencyKey: string }]>)
      .map(([input]) => input)
      .find((input) => input.recipient === recipient && input.idempotencyKey.endsWith(':email'))!;
    // Every supplier quotes in the portal. One without an account is invited along with the request; one with an
    // account is not invited again.
    const portalLink = /https:\/\/supplier\.example\.test\/dashboard\/requests#supplier-work-qr_[^ ]+$/;
    expect(notice('alpha@example.test').message).toMatch(/^PMCM requested a Technicals quote from you\. Open it in your supplier portal: /);
    expect(notice('alpha@example.test').message).toMatch(portalLink);
    expect(notice('bravo@example.test').message).toContain('First set up your supplier portal account from the invitation P.R.I.S.M just sent you, then open the request: ');
    expect(notice('bravo@example.test').message).toMatch(portalLink);
    expect(invitations.provision).toHaveBeenCalledWith(expect.objectContaining({ email: 'bravo@example.test', name: 'Bravo', role: 'supplier', organization: 'Bravo', source: 'supplier_directory', sourceId: 'sup_b' }));
    expect(invitations.provision).not.toHaveBeenCalledWith(expect.objectContaining({ email: 'alpha@example.test' }));
    expect(auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({
      eventId: 'evt_1',
      actor: actor.name,
      actorRole: actor.role,
      actorEmail: actor.email,
      metadata: expect.objectContaining({ actorId: actor.id }),
    }), undefined);

    // PMCM's note is the request's message, for every supplier in the round.
    const noted = await service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech', note: 'Two stage options, please.' }, actor);
    expect(noted.map((request) => request.message)).toEqual(['Two stage options, please.', 'Two stage options, please.']);

    // UAT PRO-4: attached files go on the round every supplier in it shares; a file not in the event's files is refused.
    notificationOutboxWriter.write.mockClear();
    await service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech', fileObjectIds: ['file_brief'] }, actor);
    expect(tx.opsSupplierQuoteRound.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ fileObjectIds: ['file_brief'] }) });
    expect(notice('bravo@example.test').message).toContain('PMCM attached a file for you.');
    await expect(service.requestSupplierQuotes('evt_1', { categoryId: 'cat_tech', fileObjectIds: ['file_brief', 'file_elsewhere'] }, actor))
      .rejects.toThrow("An attached file is no longer in this event's files");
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
      { resolveQuoteSupplier: vi.fn(async () => ({ id: 'sup_1', name: quote.supplierName, categoryId: null, category: { name: 'Technicals' } })) } as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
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
      { resolveQuoteSupplier: vi.fn() } as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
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
      prisma as any, { write: vi.fn() } as any, { write: vi.fn() } as any, new WorkflowCommandService(), {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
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
      prisma as any, { write: vi.fn() } as any, { write: vi.fn() } as any, new WorkflowCommandService(), {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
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
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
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
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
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
      {} as never, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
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

type ScenarioQuote = {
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
  previousAmount: number | null;
  amount: number;
  acceptableMin: number | null;
  acceptableMax: number | null;
  selectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);
const manilaDay = (date: Date) => new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * A supplier's quote request in the supplier portal. `quoteVersion: null` is a request with no quote yet; a number is
 * an existing quote at that version. `deadline` is days from now (negative: passed).
 */
function createQuoteScenario(options: {
  quoteVersion: number | null;
  deadline?: number;
  status?: string;
  revisionNote?: string | null;
  revisionDueAt?: Date | null;
}) {
  const request = {
    id: 'qr_sample',
    eventId: 'evt_sample',
    status: options.status ?? (options.quoteVersion === null ? 'open' : 'submitted'),
    dueDate: inDays(options.deadline ?? 5) as Date | null,
    revisionNote: options.revisionNote ?? null,
    revisionDueAt: options.revisionDueAt ?? null,
    categoryId: null,
    supplierId: 'sup_sample',
    supplierName: 'Sonic Line Events',
    category: 'Technicals',
  };
  const quote: ScenarioQuote | null =
    options.quoteVersion === null
      ? null
      : {
          id: 'quote_sample',
          requestId: 'qr_sample',
          status: 'received',
          revisionNumber: options.quoteVersion,
          previousAmount: null,
          amount: 50000,
          acceptableMin: null,
          acceptableMax: null,
          eventId: 'evt_sample',
          supplierId: 'sup_sample',
          categoryId: 'cat_sample',
          supplierName: 'Sonic Line Events',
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
      // A read is a snapshot, as Prisma returns: a caller holding it does not see a later write.
      findFirst: vi.fn(async () => (quote ? { ...quote } : (created[0] as unknown as ScenarioQuote | undefined) ?? null)),
      // Like Prisma updateMany: the version the caller read must still be the current one at write time.
      updateMany: vi.fn(async ({ where, data }: {
        where: { revisionNumber?: number; status?: { notIn: string[] } };
        data: Record<string, unknown> & { revisionNumber?: { increment: number } };
      }) => {
        if (!quote) return { count: 0 };
        if (where.status?.notIn.includes(quote.status)) return { count: 0 };
        if (where.revisionNumber !== undefined && where.revisionNumber !== quote.revisionNumber) return { count: 0 };
        const { revisionNumber: bump, ...rest } = data;
        Object.assign(quote, rest);
        if (bump?.increment) quote.revisionNumber += bump.increment;
        return { count: 1 };
      }),
      findUniqueOrThrow: vi.fn(async () => ({ ...quote })),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const timestamp = new Date('2026-06-20T08:00:00.000Z');
        const row = { ...data, createdAt: timestamp, updatedAt: timestamp };
        created.push(row);
        return row;
      }),
    },
    opsSupplier: { findUnique: vi.fn(async () => ({ email: 'ops@sonic.test' })) },
    $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(prisma)),
  };
  const auditWriter = { write: vi.fn(async () => undefined) };
  const notificationOutboxWriter = { write: vi.fn(async () => undefined) };
  const service = new CommercialWorkflowService(
    prisma as any,
    auditWriter as any,
    notificationOutboxWriter as any,
    new WorkflowCommandService(),
    {} as any, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' }, noQuoteFiles as never, noSupplierAccounts as never, noInvitations as never,
  );
  return { service, prisma, request, quote, created, versions, auditWriter, notificationOutboxWriter };
}

describe('CommercialWorkflowService quote versions and revisions', () => {
  it('keeps the first quote as version 1', async () => {
    const { service, prisma, created, versions, request } = createQuoteScenario({ quoteVersion: null });

    const result = await service.submitSupplierQuote('qr_sample', { amount: 50000 });

    expect(prisma.opsSupplierQuote.create).toHaveBeenCalledTimes(1);
    expect(created[0].revisionNumber).toBe(1);
    expect(result.revisionNumber).toBe(1);
    expect(versions.map((version) => [version.versionNumber, version.amount, version.askedNote])).toEqual([[1, 50000, null]]);
    expect(request.status).toBe('submitted');
    expect(versions.map((version) => [version.versionNumber, version.amount])).toEqual([[1, 50000]]);
  });

  it('lets the supplier update their quote as often as they need until the deadline, keeping every version', async () => {
    const { service, quote, versions } = createQuoteScenario({ quoteVersion: 1 });

    await service.reviseSupplierQuote('qr_sample', { amount: 60000 });
    const latest = await service.reviseSupplierQuote('qr_sample', { amount: 55000 });

    expect(latest.revisionNumber).toBe(3);
    // PMCM sees what changed: the amount of the version before the latest one.
    expect(latest.previousAmount).toBe(60000);
    expect(quote?.amount).toBe(55000);
    expect(versions.map((version) => [version.versionNumber, version.amount])).toEqual([[2, 60000], [3, 55000]]);
  });

  it('treats an identical resend as a replay that makes no new version and has no side effects', async () => {
    const { service, prisma, quote, versions, auditWriter } = createQuoteScenario({ quoteVersion: 1 });

    const viaSubmit = await service.submitSupplierQuote('qr_sample', { amount: 50000, inclusions: [], paymentTerms: '', notes: '' });
    const viaRevise = await service.reviseSupplierQuote('qr_sample', { amount: 50000 });

    expect([viaSubmit.revisionNumber, viaRevise.revisionNumber, quote?.revisionNumber]).toEqual([1, 1, 1]);
    expect(prisma.opsSupplierQuote.updateMany).not.toHaveBeenCalled();
    expect(versions).toHaveLength(0);
    expect(auditWriter.write).not.toHaveBeenCalled();
  });

  it('locks the quote after the deadline unless PMCM asks for a revised quote', async () => {
    const { service, quote, versions } = createQuoteScenario({ quoteVersion: 1, deadline: -1 });

    await expect(service.reviseSupplierQuote('qr_sample', { amount: 45000 })).rejects.toThrow('can only change when PMCM asks for a revised quote');
    expect(quote?.revisionNumber).toBe(1);
    expect(versions).toHaveLength(0);
  });

  it('PMCM asks as many times as it needs; each ask takes one answer, recorded with what PMCM asked for', async () => {
    const { service, request, quote, versions, notificationOutboxWriter, auditWriter } = createQuoteScenario({ quoteVersion: 1, deadline: -1 });
    const actor = verifiedAdminActor();
    const due = manilaDay(inDays(3));

    const asked = await service.askForQuoteRevision('evt_sample', 'quote_sample', { note: 'Drop the LED wall to bring the price down.', dueDate: due }, actor);
    expect(asked.requestId).toBe('qr_sample');
    expect(request).toMatchObject({ status: 'revision_requested', revisionNote: 'Drop the LED wall to bring the price down.' });
    // The supplier is told what to change, by when, and where to answer.
    expect(notificationOutboxWriter.write).toHaveBeenCalledWith(expect.objectContaining({
      recipient: 'ops@sonic.test',
      channel: 'email',
      message: `PMCM asked you to revise your Technicals quote. Drop the LED wall to bring the price down. Send your revised quote by ${due}: https://supplier.example.test/dashboard/requests#supplier-work-qr_sample`,
    }), undefined);
    expect(auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({ action: 'Asked Sonic Line Events for a revised Technicals quote' }), undefined);

    // A second ask waits for the first to be answered.
    await expect(service.askForQuoteRevision('evt_sample', 'quote_sample', { note: 'Also cut the stage.', dueDate: due }, actor)).rejects.toThrow('already asked');

    // The supplier answers once, past the quote deadline; the ask closes.
    await service.reviseSupplierQuote('qr_sample', { amount: 42000 });
    expect(request).toMatchObject({ status: 'revised', revisionNote: null, revisionDueAt: null });
    await expect(service.reviseSupplierQuote('qr_sample', { amount: 41000 })).rejects.toThrow('can only change when PMCM asks');

    // PMCM can ask again.
    await service.askForQuoteRevision('evt_sample', 'quote_sample', { note: 'One more look at payment terms.', dueDate: due }, actor);
    await service.reviseSupplierQuote('qr_sample', { amount: 42000, paymentTerms: '30% down' });

    expect(quote?.revisionNumber).toBe(3);
    expect(versions.map((version) => [version.versionNumber, version.askedNote])).toEqual([
      [2, 'Drop the LED wall to bring the price down.'],
      [3, 'One more look at payment terms.'],
    ]);
  });

  it('lets only PMCM ask for a revised quote', async () => {
    const { service, request } = createQuoteScenario({ quoteVersion: 1, deadline: -1 });
    const supplierActor = { ...verifiedAdminActor(), id: 'usr_sonic', role: OpsUserRole.Supplier, email: 'ops@sonic.test' };
    await expect(service.askForQuoteRevision('evt_sample', 'quote_sample', { note: 'Lower it.', dueDate: manilaDay(inDays(3)) }, supplierActor)).rejects.toBeInstanceOf(ForbiddenException);
    expect(request.status).toBe('submitted');
  });

  it('refuses an ask with a passed due date, or on a quote PMCM already selected', async () => {
    const actor = verifiedAdminActor();
    const past = createQuoteScenario({ quoteVersion: 1, deadline: -1 });
    await expect(past.service.askForQuoteRevision('evt_sample', 'quote_sample', { note: 'Lower it.', dueDate: manilaDay(inDays(-1)) }, actor)).rejects.toThrow('has not passed yet');

    const selected = createQuoteScenario({ quoteVersion: 1, deadline: -1 });
    if (selected.quote) selected.quote.status = 'selected';
    await expect(selected.service.askForQuoteRevision('evt_sample', 'quote_sample', { note: 'Lower it.', dueDate: manilaDay(inDays(3)) }, actor)).rejects.toThrow('closed');
    expect(selected.request.status).toBe('submitted');
  });

  it('lets an unanswered ask lapse at its due date: the last quote stands and stays locked', async () => {
    const { service, request, quote } = createQuoteScenario({
      quoteVersion: 1, deadline: -5, status: 'revision_requested', revisionNote: 'Lower it.', revisionDueAt: inDays(-1),
    });

    await expect(service.reviseSupplierQuote('qr_sample', { amount: 45000 })).rejects.toThrow('can only change when PMCM asks');
    expect(request).toMatchObject({ status: 'submitted', revisionNote: null, revisionDueAt: null });
    expect(quote?.amount).toBe(50000);
  });

  it('accepts only one of two concurrent updates instead of letting the loser overwrite it', async () => {
    const { service, prisma, quote, versions } = createQuoteScenario({ quoteVersion: 1 });

    const outcomes = await Promise.allSettled([
      service.reviseSupplierQuote('qr_sample', { amount: 60000 }),
      service.reviseSupplierQuote('qr_sample', { amount: 70000 }),
    ]);

    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    // Both read version 1 before either wrote, so both reached the write: the compare-and-swap refused the loser.
    expect(prisma.opsSupplierQuote.updateMany).toHaveBeenCalledTimes(2);
    expect((outcomes.find((outcome) => outcome.status === 'rejected') as PromiseRejectedResult).reason.message).toMatch(/changed while this update was being sent/);
    expect(quote?.revisionNumber).toBe(2);
    expect(versions).toHaveLength(1);
  });

  it('refuses an update once PMCM selected or locked the quote, including a selection made after validation', async () => {
    const locked = createQuoteScenario({ quoteVersion: 1 });
    if (locked.quote) locked.quote.status = 'selected';
    await expect(locked.service.reviseSupplierQuote('qr_sample', { amount: 60000 })).rejects.toThrow('Supplier quote is already locked');

    const raced = createQuoteScenario({ quoteVersion: 1 });
    raced.prisma.$transaction.mockImplementationOnce(async (callback) => {
      if (raced.quote) raced.quote.status = 'selected';
      return callback(raced.prisma);
    });
    await expect(raced.service.reviseSupplierQuote('qr_sample', { amount: 60000 })).rejects.toThrow();
    expect(raced.quote?.revisionNumber).toBe(1);
    expect(raced.prisma.opsSupplierQuoteRequest.update).not.toHaveBeenCalled();
  });

  it('creates one quote when the same first submission arrives twice at once, and refuses a different second one', async () => {
    const same = createQuoteScenario({ quoteVersion: null });
    const body = { amount: 50000, inclusions: ['6 kiosks'], paymentTerms: '', notes: '' };
    const [first, second] = await Promise.all([
      same.service.submitSupplierQuote('qr_sample', body),
      same.service.submitSupplierQuote('qr_sample', body),
    ]);
    expect(same.created).toHaveLength(1);
    expect(second.id).toBe(first.id);
    // Both passed the no-quote-yet check; the claim on the request, not that read, kept the second from creating one.
    expect(same.prisma.opsSupplierQuoteRequest.updateMany).toHaveBeenCalledTimes(2);

    const different = createQuoteScenario({ quoteVersion: null });
    const outcomes = await Promise.allSettled([
      different.service.submitSupplierQuote('qr_sample', { amount: 50000 }),
      different.service.submitSupplierQuote('qr_sample', { amount: 45000 }),
    ]);
    expect(different.created).toHaveLength(1);
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((outcomes.find((outcome) => outcome.status === 'rejected') as PromiseRejectedResult).reason.message).toMatch(/already sent for this request/);
  });
});
