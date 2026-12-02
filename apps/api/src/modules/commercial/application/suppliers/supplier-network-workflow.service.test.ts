import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OpsUserRole, SupplierVerificationStatus, WorkflowCommandService } from '@prism/kernel/event-core';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import type { PrismVerifiedEventActor } from '@prism/types';
import { SupplierNetworkWorkflowService } from './supplier-network-workflow.service';

function createService(overrides: {
  documentVault?: Record<string, unknown>;
  workflowCommandService?: WorkflowCommandService;
  workflowCommandServiceFactory?: (prisma: any) => WorkflowCommandService;
} = {}) {
  const request = {
    id: 'qr_sonic',
    eventId: 'evt_sample',
    supplierId: 'sup_sonicline',
    categoryId: 'cat_technicals',
    supplierName: 'Sonic Line Events',
    category: 'Technicals',
    message: 'Summit quote request.',
    dueDate: null,
    accessToken: 'supplier-token',
    confidentialBid: false,
    createdAt: new Date('2026-10-02T09:00:00.000Z'),
    eventDayVerificationStatus: SupplierVerificationStatus.SelfReported,
    eventDayVerifiedAt: null,
    eventDayVerifiedBy: null,
    eventDayVerificationNotes: '',
    eventDayStatus: 'not_started',
    eventDayStatusAt: null as Date | null,
    eventDayNotes: '',
    status: 'pending',
    assignmentStatus: 'pending_confirmation',
    assignmentConfirmedAt: null,
    readinessStatus: 'not_requested',
    readinessConfirmedAt: null,
    readinessNotes: '',
    statusPhotoFileName: null,
    contractDocumentId: null,
  };
  let schedule: Record<string, unknown> | null = null;
  const reliabilityNotes: Array<Record<string, unknown>> = [];
  const audit = vi.fn();
  const notify = vi.fn(async () => ({}));
  const suppliers = {
    listSuppliers: vi.fn(async () => [
      { id: 'sup_sonicline', name: 'Sonic Line Events', email: 'supplier@example.com' },
    ]),
  };
  const eventAccessPolicyService = new EventAccessPolicyService({ write: vi.fn() } as any);
  const prisma = {
    $queryRaw: vi.fn(async () => []),
    opsSupplier: { findUnique: vi.fn(async () => ({ email: 'supplier@example.com' })) },
    opsEvent: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => (where.id === 'evt_sample' ? { id: 'evt_sample', eventName: 'Summit', archived: false, clientPortalStatus: 'unlocked' } : null)),
    },
    opsSupplierReliabilityNote: {
      upsert: vi.fn(async ({ where, create }: { where: { idempotencyKey: string }; create: Record<string, unknown> }) => {
        const existing = reliabilityNotes.find((note) => note.idempotencyKey === where.idempotencyKey);
        if (existing) return existing;
        reliabilityNotes.push(create);
        return create;
      }),
    },
    opsSupplierQuoteRequest: {
      // The other suppliers booked on the same event, told when one withdraws (UAT 7.8).
      findMany: vi.fn(async () => [{ id: 'qr_lumina', supplier: { email: 'lumina@example.com' } }]),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => (where.id === request.id ? request : null)),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(request, data)),
      findUniqueOrThrow: vi.fn(async () => request),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; status?: string; assignmentStatus?: string | null; eventDayStatus?: string }; data: Record<string, unknown> }) => {
        if (where.status && request.status !== where.status) return { count: 0 };
        if (Object.prototype.hasOwnProperty.call(where, 'assignmentStatus') && request.assignmentStatus !== where.assignmentStatus) return { count: 0 };
        if (where.eventDayStatus && request.eventDayStatus !== where.eventDayStatus) return { count: 0 };
        Object.assign(request, data);
        return { count: 1 };
      }),
    },
    opsSupplierSchedule: {
      findUnique: vi.fn(async () => schedule),
      upsert: vi.fn(async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
        if (!schedule) schedule = { ...create, status: 'planned', revision: 1, acknowledgedRevision: null };
        else schedule = { ...schedule, ...update, revision: Number(schedule.revision) + 1, acknowledgedRevision: null };
        schedule.createdAt ??= new Date('2026-10-02T09:00:00.000Z');
        schedule.updatedAt = new Date('2026-10-02T09:00:00.000Z');
        return schedule;
      }),
    },
    $transaction: vi.fn(async (callback: (tx: Record<string, unknown>) => Promise<unknown>) => callback(prisma as unknown as Record<string, unknown>)),
  };
  const documentVault = overrides.documentVault ?? {};
  const eventReferences = { findOperationsEvent: vi.fn(async (eventId: string): Promise<Record<string, unknown>> => ({ id: eventId, archived: false, status: 'event_day' })) };
  const service = new SupplierNetworkWorkflowService(
    prisma as any,
    suppliers as any,
    {} as any,
    { write: audit } as any,
    eventAccessPolicyService,
    overrides.workflowCommandService ?? overrides.workflowCommandServiceFactory?.(prisma) ?? new WorkflowCommandService(),
    {} as any,
    { queue: vi.fn(async () => ({})) } as any,
    documentVault as any,
    eventReferences as any,
    { write: notify } as any,
    {
      findConfirmedSupplierUpload: vi.fn(async ({ objectId, logicalTargetPrefix }: { objectId: string; logicalTargetPrefix: string }) =>
        objectId === 'obj_dock' && logicalTargetPrefix === 'supplier-status:qr_sonic:'
          ? { id: 'obj_dock', originalFileName: 'dock.jpg' }
          : null),
    } as any,
  );
  return { service, prisma, audit, notify, request, suppliers, documentVault, reliabilityNotes, eventReferences, getSchedule: () => schedule };
}

function createCommandReceiptStore() {
  const receipts = new Map<string, { id: string; payloadHash: string | null; result: unknown; key: Record<string, unknown> }>();
  const receiptKey = (key: Record<string, unknown>) => JSON.stringify({
    commandName: key.commandName,
    idempotencyKey: key.idempotencyKey,
    actorId: key.actorId,
    eventScope: key.eventScope,
  });
  return {
    find: vi.fn(async (key: Record<string, unknown>) => receipts.get(receiptKey(key)) ?? null),
    create: vi.fn(async (input: Record<string, unknown>) => {
      const entry = { id: `receipt_${receipts.size + 1}`, payloadHash: input.payloadHash as string | null, result: null, key: input };
      receipts.set(receiptKey(input), entry);
      return { id: entry.id };
    }),
    complete: vi.fn(async (id: string, result: unknown) => {
      for (const [key, entry] of receipts) {
        if (entry.id === id) receipts.set(key, { ...entry, result });
      }
    }),
  };
}

describe('SupplierNetworkWorkflowService', () => {
  it('keeps PMCM verification notes and verifier identity out of supplier command responses', async () => {
    const { service, request } = createService();
    Object.assign(request, {
      status: 'selected',
      eventDayVerificationStatus: SupplierVerificationStatus.Verified,
      eventDayVerifiedAt: new Date('2026-10-02T10:00:00.000Z'),
      eventDayVerifiedBy: 'PMCM-SENTINEL-verifier',
      eventDayVerificationNotes: 'PMCM-SENTINEL-note',
    });
    const supplier = {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline',
      email: 'supplier@example.com', explicit: true, verified: true,
    };

    const assigned = await service.confirmSupplierAssignment('qr_sonic', supplier);
    const ready = await service.confirmSupplierReadiness('qr_sonic', { notes: 'Supplier-authored readiness note.' }, supplier);
    const eventStatus = await service.updateSupplierEventStatus('qr_sonic', { status: 'arrived', notes: 'At dock.' }, supplier);

    for (const response of [assigned, ready, eventStatus]) {
      expect(JSON.stringify(response)).not.toContain('PMCM-SENTINEL');
      expect(response).not.toHaveProperty('eventDayVerifiedBy');
      expect(response).not.toHaveProperty('eventDayVerificationNotes');
    }
    // Supplier-authored readiness notes and the supplier's own status stay visible to the supplier.
    expect(ready.readinessNotes).toBe('Supplier-authored readiness note.');
    expect(eventStatus.eventDayStatus).toBe('arrived');
  });

  it('records a status photo only when it is a confirmed upload for this assignment', async () => {
    const { service, request, audit } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed', supplierId: 'sup_sonicline' });
    const supplier = {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline',
      email: 'supplier@example.com', explicit: true, verified: true,
    };

    await expect(service.updateSupplierEventStatus('qr_sonic', { status: 'arrived', storedObjectId: 'obj_other' }, supplier))
      .rejects.toThrow('The status photo is not a confirmed upload for this assignment');
    expect(request.eventDayStatus).toBe('not_started');

    const arrived = await service.updateSupplierEventStatus('qr_sonic', { status: 'arrived', storedObjectId: 'obj_dock' }, supplier);
    expect(arrived.statusPhotoFileName).toBe('dock.jpg');
    expect(audit.mock.calls.some(([entry]) => entry.metadata?.photoStoredObjectId === 'obj_dock' && entry.metadata?.photoFileName === 'dock.jpg')).toBe(true);
  });

  it('takes event-day status only for an event that is on, and only leaving once it has ended', async () => {
    const { service, request, eventReferences } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed', supplierId: 'sup_sonicline' });
    const supplier = { name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline', email: 'supplier@example.com', explicit: true, verified: true };

    eventReferences.findOperationsEvent.mockResolvedValueOnce({ id: 'evt_sample', archived: false, status: 'cancelled', actualEndedAt: null });
    await expect(service.updateSupplierEventStatus('qr_sonic', { status: 'arrived' }, supplier)).rejects.toThrow('This event is closed');

    eventReferences.findOperationsEvent.mockResolvedValue({ id: 'evt_sample', archived: false, status: 'event_day', actualEndedAt: new Date(Date.UTC(2026, 9, 2, 22)) });
    await expect(service.updateSupplierEventStatus('qr_sonic', { status: 'arrived' }, supplier)).rejects.toThrow('only leaving can be reported');
    expect(request.eventDayStatus).toBe('not_started');
  });

  it('accepts supplier event-day status only in order, replays the current status, and rejects skips and backward steps', async () => {
    const { service, request, prisma, audit } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed' });
    const supplier = {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline',
      email: 'supplier@example.com', explicit: true, verified: true,
    };
    const report = (status: 'arrived' | 'set_up_ready' | 'done_leaving') =>
      service.updateSupplierEventStatus('qr_sonic', { status }, supplier);

    await expect(report('done_leaving')).rejects.toThrow(/cannot skip ahead to "done leaving"\. Report "arrived" next/);
    await expect(report('set_up_ready')).rejects.toThrow(BadRequestException);
    expect(request.eventDayStatus).toBe('not_started');

    expect((await report('arrived')).eventDayStatus).toBe('arrived');
    await expect(report('done_leaving')).rejects.toThrow(/Report "set-up ready" next/);

    const writesBeforeReplay = prisma.opsSupplierQuoteRequest.updateMany.mock.calls.length;
    const auditsBeforeReplay = audit.mock.calls.length;
    expect((await report('arrived')).eventDayStatus).toBe('arrived');
    expect(prisma.opsSupplierQuoteRequest.updateMany.mock.calls).toHaveLength(writesBeforeReplay);
    expect(audit.mock.calls).toHaveLength(auditsBeforeReplay);

    expect((await report('set_up_ready')).eventDayStatus).toBe('set_up_ready');
    await expect(report('arrived')).rejects.toThrow(/cannot move backward to "arrived"/);
    expect((await report('done_leaving')).eventDayStatus).toBe('done_leaving');
    await expect(report('set_up_ready')).rejects.toThrow(/already complete and cannot move back/);
  });


  it.each(['supplier', 'pmcm'])('refuses a stale %s status write without overwriting a concurrent correction or auditing it', async (kind) => {
    const { service, request, prisma, audit } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed', eventDayStatus: 'arrived' });
    const update = prisma.opsSupplierQuoteRequest.updateMany.getMockImplementation();
    if (!update) throw new Error('Missing fixture update behavior');
    prisma.opsSupplierQuoteRequest.updateMany.mockImplementationOnce(async (input) => {
      request.eventDayStatus = 'done_leaving';
      return update(input);
    });
    const supplier = { name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline', email: 'supplier@example.com', explicit: true, verified: true };
    const pmcm = { id: 'pmcm_1', name: 'PMCM Admin', role: OpsUserRole.PmcmAdmin, explicit: true, verified: true };
    const command = kind === 'supplier'
      ? service.updateSupplierEventStatus('qr_sonic', { status: 'set_up_ready' }, supplier)
      : service.correctSupplierEventStatus('evt_sample', 'qr_sonic', { status: 'not_started', reason: 'Correct mistaken arrival' }, pmcm);
    await expect(command).rejects.toBeInstanceOf(ConflictException);
    expect(request.eventDayStatus).toBe('done_leaving');
    expect(audit).not.toHaveBeenCalled();
  });

  it('lets PMCM correct a supplier status in either direction with a reason, and the supplier continues from it', async () => {
    const { service, request, prisma, audit, notify } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed', eventDayStatus: 'done_leaving' });
    const supplier = {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline',
      email: 'supplier@example.com', explicit: true, verified: true,
    };
    const pmcm = { id: 'pmcm_1', name: 'PMCM Admin', email: 'admin@pmcm.test', role: OpsUserRole.PmcmAdmin, explicit: true, verified: true };
    const correct = (status: 'not_started' | 'arrived' | 'set_up_ready' | 'done_leaving', reason = 'Reported by mistake') =>
      service.correctSupplierEventStatus('evt_sample', 'qr_sonic', { status, reason }, pmcm);

    const back = await correct('arrived');
    expect(back.eventDayStatus).toBe('arrived');
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'PMCM Admin',
        metadata: expect.objectContaining({ previousStatus: 'done_leaving', status: 'arrived', reason: 'Reported by mistake' }),
      }),
      undefined,
    );
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: 'supplier@example.com', message: expect.stringContaining('Reported by mistake') }),
      undefined,
    );

    // The supplier's own rule still applies, continuing from the corrected status.
    await expect(service.updateSupplierEventStatus('qr_sonic', { status: 'done_leaving' }, supplier)).rejects.toThrow(/Report "set-up ready" next/);
    expect((await service.updateSupplierEventStatus('qr_sonic', { status: 'set_up_ready' }, supplier)).eventDayStatus).toBe('set_up_ready');

    // PMCM may also move forward, past the supplier's order, or reset to not started.
    expect((await correct('done_leaving')).eventDayStatus).toBe('done_leaving');
    expect((await correct('not_started')).eventDayStatus).toBe('not_started');
    await expect(service.updateSupplierEventStatus('qr_sonic', { status: 'set_up_ready' }, supplier)).rejects.toThrow(/Report "arrived" next/);

    const writes = prisma.opsSupplierQuoteRequest.update.mock.calls.length;
    const audits = audit.mock.calls.length;
    const notifications = notify.mock.calls.length;
    expect((await correct('not_started', 'Same again')).eventDayStatus).toBe('not_started');
    expect(prisma.opsSupplierQuoteRequest.update.mock.calls).toHaveLength(writes);
    expect(audit.mock.calls).toHaveLength(audits);
    expect(notify.mock.calls).toHaveLength(notifications);
  });

  it('records a reliability note against the supplier when PMCM withdraws a booked assignment, once', async () => {
    const { service, request, reliabilityNotes, audit, notify } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', supplier: { email: 'Supplier@Example.com' } });
    const pmcm = { id: 'pmcm_1', name: 'PMCM Admin', email: 'admin@pmcm.test', role: OpsUserRole.PmcmAdmin, explicit: true, verified: true };

    await service.withdrawSupplier('qr_sonic', 'Double-booked on the same date', pmcm, 'evt_sample');

    expect(reliabilityNotes).toEqual([
      expect.objectContaining({
        supplierId: 'sup_sonicline',
        eventId: 'evt_sample',
        note: 'Withdrawn from Summit (Technicals) after being assigned: Double-booked on the same date. No replacement referred yet',
        createdBy: 'PMCM Admin',
        idempotencyKey: 'supplier-withdraw-note:qr_sonic',
      }),
    ]);
    expect(audit).toHaveBeenCalled();
    // UAT 8.9 / 7.8: PMCM is alerted with the reason, and the supplier is asked to refer a replacement at the same rate.
    const notices = (notify.mock.calls as unknown as Array<[{ recipient: string; message: string }]>).map(([notice]) => notice);
    expect(notices).toEqual(expect.arrayContaining([
      expect.objectContaining({ recipient: 'PMCM Admin', message: expect.stringContaining('Reason: Double-booked on the same date. No replacement referred yet') }),
      expect.objectContaining({ recipient: 'supplier@example.com', message: expect.stringContaining('refer an equivalent replacement who can serve the event at the same rate') }),
      // UAT 7.8: the event's coordinators and the other booked suppliers hear about it too.
      expect.objectContaining({ recipient: 'Coordinator', message: expect.stringContaining('withdrew from Summit') }),
      expect.objectContaining({ recipient: 'lumina@example.com', message: expect.stringContaining('the Technicals supplier has withdrawn') }),
    ]));
    await expect(service.withdrawSupplier('qr_sonic', 'again', pmcm, 'evt_sample')).rejects.toThrow('Only a selected supplier assignment can be withdrawn');
    expect(reliabilityNotes).toHaveLength(1);
  });

  it('lets a supplier withdraw from their own booking with a reason, and alerts PMCM (UAT 8.9)', async () => {
    const { service, request, reliabilityNotes, audit, notify } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', supplier: { email: 'supplier@example.com' } });
    const supplier = { name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline', email: 'supplier@example.com', explicit: true, verified: true };
    const otherSupplier = { ...supplier, name: 'Other Supplier', supplierId: 'sup_other', email: 'other@example.com' };

    // A supplier account that does not own the booking is refused (here it is not in the directory at all).
    await expect(service.withdrawSupplier('qr_sonic', 'Not mine', otherSupplier)).rejects.toThrow('Supplier profile not found');
    expect(request.assignmentStatus).toBe('confirmed');

    const withdrawn = await service.withdrawSupplier('qr_sonic', 'Our only truck broke down', supplier);

    expect(withdrawn.assignmentStatus).toBe('withdrawn');
    expect(reliabilityNotes).toHaveLength(1);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ actor: 'Sonic Line Events', metadata: { withdrawnBy: 'supplier' } }), undefined);
    const notices = (notify.mock.calls as unknown as Array<[{ recipient: string; message: string }]>).map(([notice]) => notice);
    expect(notices).toEqual(expect.arrayContaining([
      expect.objectContaining({ recipient: 'PMCM Admin', message: expect.stringContaining('from their supplier account. Reason: Our only truck broke down') }),
      expect.objectContaining({ recipient: 'supplier@example.com', message: expect.stringContaining('PMCM received your withdrawal') }),
    ]));
  });

  it('keeps the replacement the withdrawing supplier referred, and thanks them for it (UAT 7.8)', async () => {
    const { service, request, reliabilityNotes, notify } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', supplier: { email: 'supplier@example.com' } });
    const pmcm = { id: 'pmcm_1', name: 'PMCM Admin', email: 'admin@pmcm.test', role: OpsUserRole.PmcmAdmin, explicit: true, verified: true };

    await service.withdrawSupplier('qr_sonic', 'Crew illness', pmcm, 'evt_sample', { supplierName: 'Lumina Lights', contact: '0917 555 0101', sameRate: true });

    expect(reliabilityNotes[0]?.note).toContain('Referred replacement: Lumina Lights (0917 555 0101), at the same rate');
    const supplierNotice = (notify.mock.calls as unknown as Array<[{ recipient: string; message: string }]>).map(([notice]) => notice).find((notice) => notice.recipient === 'supplier@example.com');
    expect(supplierNotice?.message).toContain('Thank you for referring Lumina Lights. PMCM will contact them at the rate you had agreed.');
  });

  it('records an on-site status report in the supplier order, audits who reported it, and keeps it inside the event', async () => {
    const { service, request, audit } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed' });
    const assistant = { id: 'coord_user_1', name: 'Ingress Assistant', email: 'ingress@pmcm.test', role: OpsUserRole.Coordinator, explicit: true, verified: true };

    await expect(service.reportSupplierEventStatusOnSite('evt_sample', 'qr_sonic', { status: 'set_up_ready' }, assistant)).rejects.toThrow(/Report "arrived" next/);
    await expect(service.reportSupplierEventStatusOnSite('evt_other', 'qr_sonic', { status: 'arrived' }, assistant)).rejects.toThrow('Supplier quote request not found');
    expect(request.eventDayStatus).toBe('not_started');

    expect((await service.reportSupplierEventStatusOnSite('evt_sample', 'qr_sonic', { status: 'arrived', notes: 'Truck at dock 2' }, assistant)).eventDayStatus).toBe('arrived');
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'Ingress Assistant',
        metadata: expect.objectContaining({ status: 'arrived', reportedOnSite: true, reportedById: 'coord_user_1', notes: 'Truck at dock 2' }),
      }),
      undefined,
    );
    await expect(service.reportSupplierEventStatusOnSite('evt_sample', 'qr_sonic', { status: 'arrived' }, assistant)).resolves.toBeDefined();
    expect(audit).toHaveBeenCalledTimes(1);
  });

  it('refuses a status correction without a reason, from non-PMCM roles, or for another event', async () => {
    const { service, request, prisma, notify } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed', eventDayStatus: 'arrived' });
    const pmcm = { id: 'pmcm_1', name: 'PMCM Admin', email: 'admin@pmcm.test', role: OpsUserRole.PmcmAdmin, explicit: true, verified: true };

    await expect(service.correctSupplierEventStatus('evt_sample', 'qr_sonic', { status: 'not_started', reason: '   ' }, pmcm)).rejects.toThrow(/reason is required/);
    await expect(service.correctSupplierEventStatus('evt_other', 'qr_sonic', { status: 'not_started', reason: 'Wrong event' }, pmcm)).rejects.toThrow('Supplier quote request not found');
    for (const role of [OpsUserRole.Supplier, OpsUserRole.Client, OpsUserRole.Guest, OpsUserRole.Coordinator]) {
      await expect(
        service.correctSupplierEventStatus('evt_sample', 'qr_sonic', { status: 'not_started', reason: 'Nope' }, { name: 'Someone', role, explicit: true, verified: true }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(request.eventDayStatus).toBe('arrived');
    expect(prisma.opsSupplierQuoteRequest.update).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('lets a supplier report arrival after the automatic late flag', async () => {
    const { service, request } = createService();
    Object.assign(request, { status: 'selected', assignmentStatus: 'confirmed', readinessStatus: 'confirmed', eventDayStatus: 'late' });
    const supplier = {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline',
      email: 'supplier@example.com', explicit: true, verified: true,
    };

    const updated = await service.updateSupplierEventStatus('qr_sonic', { status: 'arrived' }, supplier);

    expect(updated.eventDayStatus).toBe('arrived');
  });

  it('verifies supplier event-day status with the trusted actor identity', async () => {
    const { service, prisma, audit } = createService();

    const input = { verificationStatus: SupplierVerificationStatus.Verified, verifiedBy: 'Ms. Mys', notes: 'Setup checked.' };
    const updated = await service.verifySupplierEventStatus(
      'evt_sample',
      'qr_sonic',
      input,
      { name: 'PMCM Admin', role: OpsUserRole.PmcmAdmin, explicit: true },
    );

    expect(updated.eventDayVerificationStatus).toBe(SupplierVerificationStatus.Verified);
    expect(updated.eventDayVerifiedBy).toBe('PMCM Admin');
    expect(updated.eventDayVerifiedBy).not.toBe('Ms. Mys');
    expect(prisma.opsSupplierQuoteRequest.findUnique).toHaveBeenCalledWith({ where: { id: 'qr_sonic' } });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'evt_sample',
        actor: 'PMCM Admin',
        action: 'Marked supplier setup verified: Sonic Line Events',
        actorRole: OpsUserRole.PmcmAdmin,
        affectedId: 'qr_sonic',
        metadata: { verificationStatus: SupplierVerificationStatus.Verified, verifiedBy: 'PMCM Admin', notes: 'Setup checked.' },
      }),
      undefined,
    );
  });

  it('rejects unsupported supplier event-day verification statuses before writing', async () => {
    const { service, prisma } = createService();

    await expect(
      service.verifySupplierEventStatus(
        'evt_sample',
        'qr_sonic',
        { verificationStatus: 'unknown' } as never,
        { name: 'PMCM Admin', role: OpsUserRole.PmcmAdmin, explicit: true },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.opsSupplierQuoteRequest.update).not.toHaveBeenCalled();
  });
  it('denies client and guest actors from mutating supplier assignments', async () => {
    const { service, prisma, suppliers } = createService();

    await expect(
      service.confirmSupplierAssignment('qr_sonic', {
        name: 'Ana Reyes',
        role: OpsUserRole.Client,
        clientName: 'Ana Reyes',
        explicit: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.confirmSupplierAssignment('qr_sonic', {
        name: 'Guest User',
        role: OpsUserRole.Guest,
        explicit: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(suppliers.listSuppliers).not.toHaveBeenCalled();
    expect(prisma.opsSupplierQuoteRequest.update).not.toHaveBeenCalled();
  });

  it('rejects confirmation before PMCM selects the supplier', async () => {
    const { service, request, prisma } = createService();
    await expect(service.confirmSupplierAssignment('qr_sonic', {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline', explicit: true,
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.opsSupplierQuoteRequest.update).not.toHaveBeenCalled();
    request.status = 'selected';
  });

  it('lets a selected supplier confirm only once the client has signed the conforme', async () => {
    const { service, request, prisma } = createService();
    request.status = 'selected';
    (prisma.opsEvent.findUnique as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({ id: 'evt_sample', clientPortalStatus: 'limited' }));
    await expect(service.confirmSupplierAssignment('qr_sonic', {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline', explicit: true,
    })).rejects.toThrow(/once the client signs the conforme/);
    expect(prisma.opsSupplierQuoteRequest.updateMany).not.toHaveBeenCalled();
  });

  it('rejects confirmation when the selected state changes after validation', async () => {
    const { service, request, prisma } = createService();
    request.status = 'selected';
    const findUnique = prisma.opsSupplierQuoteRequest.findUnique as ReturnType<typeof vi.fn>;
    findUnique.mockImplementationOnce(async () => {
      const snapshot = { ...request };
      request.status = 'withdrawn';
      return snapshot;
    });

    await expect(service.confirmSupplierAssignment('qr_sonic', {
      name: 'Sonic Line Events', role: OpsUserRole.Supplier, supplierId: 'sup_sonicline', explicit: true,
    })).rejects.toThrow(/changed before confirmation/);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.opsSupplierQuoteRequest.updateMany).not.toHaveBeenCalled();
  });

  it('clears an automatic late flag when PMCM changes the ingress schedule', async () => {
    const { service, request, prisma, audit } = createService();
    request.status = 'selected';
    request.assignmentStatus = 'confirmed';
    request.eventDayStatus = 'late';
    request.eventDayStatusAt = new Date('2026-10-02T10:15:00.000Z');

    const schedule = await service.createSupplierSchedule(
      'evt_sample',
      {
        requestId: 'qr_sonic',
        ingressAt: '2026-10-02T11:00:00.000Z',
        egressAt: '2026-10-02T14:00:00.000Z',
      },
      { name: 'PMCM Admin', role: OpsUserRole.PmcmAdmin, explicit: true },
    );

    expect(schedule).toMatchObject({
      requestId: 'qr_sonic',
      supplierName: 'Sonic Line Events',
      status: 'planned',
      ingressAt: '2026-10-02T11:00:00.000Z',
      egressAt: '2026-10-02T14:00:00.000Z',
    });
    expect(request).toMatchObject({ eventDayStatus: 'not_started', eventDayStatusAt: null });
    expect(prisma.opsSupplierQuoteRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'qr_sonic', eventDayStatus: 'late' },
      data: { eventDayStatus: 'not_started', eventDayStatusAt: null },
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ lateFlagReset: true }) }),
      expect.anything(),
    );
  });

  it('leaves an acknowledged schedule revision unchanged when PMCM republishes identical details', async () => {
    const { service, request, prisma, audit, getSchedule, notify } = createService();
    request.status = 'selected';
    request.assignmentStatus = 'confirmed';
    const input = {
      requestId: 'qr_sonic',
      ingressAt: '2026-10-02T11:00:00.000Z',
      egressAt: '2026-10-02T14:00:00.000Z',
      location: 'Loading entrance',
      notes: 'Use service lift',
    };
    const actor = { name: 'PMCM Admin', role: OpsUserRole.PmcmAdmin, explicit: true };
    await service.createSupplierSchedule('evt_sample', input, actor);
    const acknowledgedSchedule = getSchedule();
    expect(acknowledgedSchedule).not.toBeNull();
    Object.assign(acknowledgedSchedule!, { acknowledgedRevision: 1, acknowledgedAt: new Date('2026-10-02T10:00:00.000Z') });

    const repeat = await service.createSupplierSchedule('evt_sample', input, actor);

    expect(repeat).toMatchObject({ supplierName: request.supplierName, status: 'planned' });
    expect(getSchedule()).toMatchObject({ revision: 1, acknowledgedRevision: 1 });
    expect(prisma.opsSupplierSchedule.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.opsSupplierQuoteRequest.updateMany).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ action: { kind: 'supplier_schedule', requestId: request.id, revision: 1 } }), expect.anything());
  });
});
