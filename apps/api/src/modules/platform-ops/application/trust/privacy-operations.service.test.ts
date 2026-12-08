import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpsUserRole, PrivacyRequestType } from '@prism/kernel/event-core';
import type { PlatformPrivacyInventory } from '@prism/contexts/read-models';
import { LifecyclePrivacyRedactorService } from '@prism/contexts/event-lifecycle';
import { CommercialPrivacyRedactorService } from '@prism/contexts/commercial';
import { OperationsPrivacyRedactorService } from '@prism/contexts/operations';
import { IdentityPrivacyRedactorService } from '@prism/contexts/identity-access';
import { PrivacyOperationsService } from './privacy-operations.service';
import {
  activeLegalHoldWhere,
  normalizePrivacyLegalHoldScope,
  privacyLegalHoldLockKeys,
  privacyRequestLegalHoldScope,
} from './privacy-legal-hold.policy';
import { AiInquiryRecords } from '../ai-governance/ai-inquiry-records.service';

const verifiedActor = {
  id: 'user_mys',
  role: OpsUserRole.PmcmAdmin,
  email: 'mys@pmcm.test',
  name: 'Mys',
  explicit: true,
  verified: true,
};

describe('PrivacyOperationsService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses normalized identity lock keys for placement, execution, and release across event scopes', () => {
    const placed = normalizePrivacyLegalHoldScope({
      subjectType: 'guest', subjectEmail: 'ignored@example.test', subjectName: '  Ana Reyes  ', eventId: ' evt_a ', reason: 'records hold',
    });
    const request = privacyRequestLegalHoldScope({
      subjectType: 'GUEST', subjectEmail: 'ignored@example.test', subjectName: 'ana reyes', eventId: 'evt_a',
    });
    const releasedRecord = { ...placed, subjectName: 'ANA REYES' };
    const otherEvent = { ...placed, eventId: 'evt_b' };

    expect(privacyLegalHoldLockKeys(placed)).toEqual(privacyLegalHoldLockKeys(request));
    expect(privacyLegalHoldLockKeys(releasedRecord)[0]).toBe(privacyLegalHoldLockKeys(request)[0]);
    expect(privacyLegalHoldLockKeys(placed)[1]).not.toBe(privacyLegalHoldLockKeys(otherEvent)[1]);
  });

  it('matches global and same-event holds while leaving another event out of a scoped deletion', () => {
    const scoped = normalizePrivacyLegalHoldScope({
      subjectType: 'client', subjectEmail: ' ANA@AYALA.TEST ', subjectName: '', eventId: 'evt_a', reason: 'records hold',
    });
    const global = { ...scoped, eventId: null };

    expect(activeLegalHoldWhere(scoped)).toEqual({
      subjectType: 'client',
      subjectEmail: 'ana@ayala.test',
      subjectName: '',
      releasedAt: null,
      OR: [{ eventId: null }, { eventId: 'evt_a' }],
    });
    expect(activeLegalHoldWhere(global)).not.toHaveProperty('OR');
    expect(activeLegalHoldWhere(global)).not.toHaveProperty('eventId');
  });

  function createService() {
    const created = {
      id: 'priv_1',
      eventId: 'evt_sample',
      subjectType: 'client',
      subjectEmail: 'ana@ayala.test',
      subjectName: 'Ana Reyes',
      requestType: PrivacyRequestType.Access,
      status: 'submitted',
      requestNotes: 'Need a copy of stored inquiry data',
      reviewReason: '',
      executionNotes: '',
      createdBy: 'Mys',
      reviewedBy: null,
      reviewedAt: null,
      executedBy: null,
      executedAt: null,
      dueAt: new Date('2026-10-03T00:00:00.000Z'),
      assignedTo: null as string | null,
      createdAt: new Date('2026-09-03T00:00:00.000Z'),
      updatedAt: new Date('2026-09-03T00:00:00.000Z'),
    };
    const legalHold = {
      id: 'hold_1', subjectType: 'client', subjectEmail: 'ana@ayala.test', subjectName: '', eventId: 'evt_sample',
      reason: 'Preserve records', placedById: verifiedActor.id, placedByName: verifiedActor.name,
      placedAt: new Date('2026-09-03T00:00:00.000Z'), releaseReason: null, releasedById: null, releasedByName: null,
      releasedAt: null, createdAt: new Date('2026-09-03T00:00:00.000Z'),
    };
    const prisma = {
      opsPrivacyRequest: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...created, ...data })),
        findMany: vi.fn(async () => [created]),
      },
      opsPrivacyLegalHold: { findMany: vi.fn(async () => [legalHold]) },
    };
    const auditService = { audit: vi.fn(async () => undefined) };
    const platformReferences = {
      findEventReference: vi.fn(async (id: string): Promise<{ id: string } | null> => ({ id })),
      findPrivacyInventory: vi.fn(async (): Promise<PlatformPrivacyInventory> => ({ events: [], approvalRequests: [] })),
    };
    const rootPrisma = { ...prisma, $transaction: vi.fn(async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma)) };
    const service = new PrivacyOperationsService(
      rootPrisma as never,
      auditService as never,
      platformReferences as never,
      new LifecyclePrivacyRedactorService(),
      new CommercialPrivacyRedactorService(),
      new OperationsPrivacyRedactorService(),
      new IdentityPrivacyRedactorService(),
      new AiInquiryRecords(),
    );
    return { service, prisma, rootPrisma, auditService, platformReferences, created, legalHold };
  }

  it('creates a submitted privacy request due 30 days after submission and writes an audit trail', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-19T08:00:00.000Z'));
    const { service, prisma, auditService, platformReferences } = createService();

    const result = await service.createRequest(
      {
        subjectType: 'Client',
        subjectEmail: 'Ana@ayala.test',
        requestType: PrivacyRequestType.Access,
        requestNotes: 'Need a copy of stored inquiry data',
        eventId: 'evt_sample',
      },
      verifiedActor,
    );

    expect(result).toMatchObject({
      status: 'submitted',
      subjectEmail: 'ana@ayala.test',
      requestType: PrivacyRequestType.Access,
      createdAt: '2026-10-19T08:00:00.000Z',
      dueAt: '2026-11-18T08:00:00.000Z',
      overdue: false,
      assignedTo: null,
    });
    expect(prisma.opsPrivacyRequest.create).toHaveBeenCalledTimes(1);
    expect(platformReferences.findEventReference).toHaveBeenCalledWith('evt_sample');
    expect(prisma.opsPrivacyRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ createdBy: verifiedActor.name }),
    });
    expect(auditService.audit).toHaveBeenCalledWith(
      'evt_sample',
      'Mys',
      'Logged privacy request: access',
      expect.objectContaining({
        actorRole: verifiedActor.role,
        actorEmail: verifiedActor.email,
        affectedType: 'privacy_request',
        metadata: expect.objectContaining({ actorId: verifiedActor.id }),
      }),
      expect.objectContaining({ prisma, actorId: verifiedActor.id }),
    );
  });

  it('lists only active holds relevant to the selected event, including subject-wide holds', async () => {
    const { service, prisma, legalHold } = createService();

    const result = await service.listLegalHolds({ eventId: 'evt_sample' });

    expect(prisma.opsPrivacyLegalHold.findMany).toHaveBeenCalledWith({
      where: { releasedAt: null, OR: [{ eventId: null }, { eventId: 'evt_sample' }] },
      orderBy: { placedAt: 'desc' },
    });
    expect(result[0]).toMatchObject({ id: legalHold.id, subjectEmail: legalHold.subjectEmail, eventId: legalHold.eventId });
  });

  it('rejects an absent event reference before persisting a privacy request', async () => {
    const { service, prisma, platformReferences } = createService();
    platformReferences.findEventReference.mockResolvedValueOnce(null);

    await expect(service.createRequest({
      subjectType: 'client', subjectEmail: 'ana@ayala.test', eventId: 'evt_missing', requestType: PrivacyRequestType.Access,
    }, verifiedActor)).rejects.toThrow('Event not found');
    expect(prisma.opsPrivacyRequest.create).not.toHaveBeenCalled();
  });

  it('builds event privacy inventory from the approved owner projection', async () => {
    const { service, platformReferences } = createService();
    platformReferences.findPrivacyInventory.mockResolvedValueOnce({
      events: [{
        id: 'evt_sample', eventName: 'Sample', clientName: 'Client', inquiryId: 'inq_1', eventDate: new Date('2030-01-01'),
        inquiry: { privacyConsentAccepted: true, privacyNoticeVersion: 'v1', marketingConsentAccepted: false },
        guestCheckIns: [
          { privacyConsentAccepted: true, privacyNoticeVersion: 'v1', marketingConsentAccepted: false },
          { privacyConsentAccepted: false, privacyNoticeVersion: '', marketingConsentAccepted: false },
        ],
        guestFeedback: [{ privacyConsentAccepted: true, privacyNoticeVersion: 'v2', marketingConsentAccepted: true }],
        guestRosterEntryCount: 3,
        guestFeedbackMedia: [{ privacyConsentAccepted: true, privacyNoticeVersion: 'v2', marketingConsentAccepted: false }],
        billingStatementCount: 2,
        paymentRecordCount: 1,
      }],
      approvalRequests: [{ privacyConsentAccepted: true, privacyNoticeVersion: 'v3', marketingConsentAccepted: false }],
    });

    const result = await service.getInventory({ eventId: 'evt_sample' });

    expect(platformReferences.findPrivacyInventory).toHaveBeenCalledWith({ eventId: 'evt_sample' });
    expect(result.events[0]).toMatchObject({ eventId: 'evt_sample', recordCount: 11 });
    expect(result.events[0]?.surfaces.map(({ surface, consentAcceptedCount }) => [surface, consentAcceptedCount])).toEqual([
      ['inquiry', 1], ['guest_check_in', 1], ['guest_roster_entry', 0], ['guest_feedback', 1], ['guest_feedback_media_metadata', 1],
      ['billing_statement', 0], ['payment_record', 0],
    ]);
    expect(result.events[0]?.surfaces.find(({ surface }) => surface === 'payment_record')).toMatchObject({ recordCount: 1, missingConsentCount: 0, dataCategories: expect.arrayContaining(['finance']) });
    expect(result.globalSurfaces[0]).toMatchObject({ recordCount: 1, consentAcceptedCount: 1 });
  });

  it('rejects unsupported privacy request types before writing', async () => {
    const { service, prisma } = createService();

    await expect(
      service.createRequest(
        { subjectType: 'client', subjectEmail: 'ana@ayala.test', requestType: 'erase-everything' },
        verifiedActor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.opsPrivacyRequest.create).not.toHaveBeenCalled();
  });

  it('rejects privacy mutations from unverified actors before opening a transaction', async () => {
    const { service, prisma, rootPrisma } = createService();
    const unverifiedActor = { ...verifiedActor, verified: false };
    const validInput = {
      subjectType: 'client',
      subjectEmail: 'ana@ayala.test',
      requestType: PrivacyRequestType.Access,
    };

    await expect(service.createRequest(validInput, unverifiedActor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.reviewRequest('priv_1', { status: 'approved' }, unverifiedActor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.executeRequest('priv_1', {}, unverifiedActor)).rejects.toBeInstanceOf(ForbiddenException);

    expect(rootPrisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.opsPrivacyRequest.create).not.toHaveBeenCalled();
  });

  function executionFixture(overrides: Record<string, string | null> = {}) {
    const { created } = createService();
    const request = { ...created, requestType: 'deletion', status: 'approved', ...overrides };
    const updateMany = () => vi.fn(async () => ({ count: 1 }));
    const advisoryLockKeys: unknown[] = [];
    const legalHold = {
      id: 'hold_1', subjectType: 'client', subjectEmail: 'ana@ayala.test', subjectName: '', eventId: 'evt_sample',
      reason: 'Preserve records', placedById: verifiedActor.id, placedByName: verifiedActor.name,
      placedAt: new Date('2026-09-03T00:00:00.000Z'), releaseReason: null, releasedById: null, releasedByName: null,
      releasedAt: null, createdAt: new Date('2026-09-03T00:00:00.000Z'),
    };
    const tx = {
      $executeRaw: vi.fn(async (_strings: TemplateStringsArray, ...values: unknown[]) => {
        advisoryLockKeys.push(values[0]);
        return 0;
      }),
      opsPrivacyRequest: {
        findUnique: vi.fn(async () => request),
        update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(request, data)),
      },
      opsUser: {
        findFirst: vi.fn(async (): Promise<{ id: string; role: string } | null> => null),
        findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => []),
        updateMany: vi.fn(async (_args: { where: unknown; data: Record<string, unknown> }) => ({ count: 1 })),
      },
      opsPasswordResetToken: { deleteMany: vi.fn(async () => ({ count: 0 })) },
      opsEmailChangeRequest: { deleteMany: vi.fn(async () => ({ count: 0 })) },
      opsUserSession: { deleteMany: vi.fn(async () => ({ count: 0 })) },
      opsBillingStatement: { findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => []), updateMany: updateMany() },
      opsSupplier: { findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => []), updateMany: updateMany() },
      opsSupplierApplication: { findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => []), updateMany: updateMany() },
      opsApprovalRequest: { findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => []), updateMany: updateMany() },
      opsGuestCheckIn: {
        findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => []),
        findFirst: vi.fn(async (): Promise<{ id: string } | null> => null),
        updateMany: updateMany(),
      },
      opsInquiry: { findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => [{ id: 'inq_legacy' }]), updateMany: updateMany() },
      opsConformeCommsDraft: { findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => []) },
      opsAiApprovalRecord: {
        findMany: vi.fn(async (): Promise<Array<{ id: string; aiAuditLogId: string }>> => []),
        deleteMany: vi.fn(async () => ({ count: 0 })),
      },
      opsAiAuditLog: {
        findMany: vi.fn(async (): Promise<Array<{ id: string; sanitizedPayload: unknown }>> => []),
        update: vi.fn(async () => undefined),
      },
      opsInquiryDetailChange: { updateMany: updateMany() },
      opsInquiryInfoRequest: { updateMany: updateMany() },
      opsEvent: { findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => [{ id: 'evt_linked' }]), updateMany: updateMany() },
      opsGuestFeedback: {
        findMany: vi.fn(async (): Promise<Array<Record<string, unknown>>> => [{ id: 'feedback_1' }]),
        findFirst: vi.fn(async (): Promise<{ id: string } | null> => null),
        updateMany: updateMany(),
      },
      opsGuestFeedbackMedia: { updateMany: updateMany() },
      opsGuestRosterEntry: {
        findMany: vi.fn(async () => [] as Array<{ id: string }>),
        findFirst: vi.fn(async (): Promise<{ id: string } | null> => null),
        update: vi.fn(async () => ({})),
        updateMany: updateMany(),
      },
      opsPrivacyLegalHold: {
        findFirst: vi.fn(async () => null as { id: string } | null),
        findUnique: vi.fn(async () => legalHold),
        findUniqueOrThrow: vi.fn(async () => legalHold),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(legalHold, data)),
        updateMany: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          Object.assign(legalHold, data);
          return { count: 1 };
        }),
      },
    };
    const prisma = { $transaction: vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx)) };
    const auditService = { audit: vi.fn(async () => undefined) };
    const lifecyclePrivacy = new LifecyclePrivacyRedactorService();
    const commercialPrivacy = new CommercialPrivacyRedactorService();
    const operationsPrivacy = new OperationsPrivacyRedactorService();
    const identityPrivacy = new IdentityPrivacyRedactorService();
    const service = new PrivacyOperationsService(
      prisma as never,
      auditService as never,
      {
        findEventReference: vi.fn(async (id: string): Promise<{ id: string } | null> => ({ id })),
        findPrivacyInventory: vi.fn(async (): Promise<PlatformPrivacyInventory> => ({ events: [], approvalRequests: [] })),
      } as never,
      lifecyclePrivacy,
      commercialPrivacy,
      operationsPrivacy,
      identityPrivacy,
      new AiInquiryRecords(),
    );
    const execute = () => service.executeRequest(request.id, {}, verifiedActor);
    return { request, tx, rootPrisma: prisma, auditService, advisoryLockKeys, service, execute, lifecyclePrivacy, commercialPrivacy, operationsPrivacy, identityPrivacy };
  }

  it('places and releases a normalized hold with one shared lock order and audit receipts', async () => {
    const { service, tx, auditService, advisoryLockKeys } = executionFixture();
    const scope = normalizePrivacyLegalHoldScope({
      subjectType: 'client', subjectEmail: ' ANA@AYALA.TEST ', eventId: ' evt_sample ', reason: ' Preserve records ',
    });

    const hold = await service.createLegalHold({
      subjectType: 'client', subjectEmail: ' ANA@AYALA.TEST ', eventId: ' evt_sample ', reason: ' Preserve records ',
    }, verifiedActor);
    const released = await service.releaseLegalHold(hold.id, { reason: ' Counsel confirmed release ' }, verifiedActor);

    expect(hold).toMatchObject({ subjectEmail: 'ana@ayala.test', subjectName: '', eventId: 'evt_sample', reason: 'Preserve records' });
    expect(released).toMatchObject({ releaseReason: 'Counsel confirmed release', releasedById: verifiedActor.id });
    expect(advisoryLockKeys).toEqual([
      ...privacyLegalHoldLockKeys(scope), ...privacyLegalHoldLockKeys(scope),
    ]);
    expect(auditService.audit).toHaveBeenCalledTimes(2);
    expect(auditService.audit).toHaveBeenCalledWith(
      'evt_sample', verifiedActor.name, 'Placed privacy legal hold', expect.objectContaining({ affectedType: 'privacy_legal_hold' }),
      expect.objectContaining({ prisma: tx, correlationId: `privacy-legal-hold:${hold.id}:place` }),
    );
  });

  it('rejects legal-hold placement by an unverified or system actor before opening a transaction', async () => {
    const { service, rootPrisma } = executionFixture();
    const input = { subjectType: 'client' as const, subjectEmail: 'ana@ayala.test', reason: 'Preserve records' };

    await expect(service.createLegalHold(input, { ...verifiedActor, verified: false })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createLegalHold(input, { ...verifiedActor, role: OpsUserRole.System })).rejects.toBeInstanceOf(ForbiddenException);
    expect(rootPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not falsely execute an approved correction request without an explicit patch', async () => {
    const { execute, request, tx, auditService } = executionFixture({ requestType: 'correction' });
    await expect(execute()).rejects.toThrow('requires an explicit name or email patch');
    expect(request.status).toBe('approved');
    expect(tx.opsPrivacyRequest.update).not.toHaveBeenCalled();
    expect(auditService.audit).not.toHaveBeenCalled();
  });

  it('keeps an approved deletion pending and performs no owner writes while a matching legal hold is active', async () => {
    const { execute, request, tx, auditService } = executionFixture();
    tx.opsPrivacyLegalHold.findFirst.mockResolvedValueOnce({ id: 'hold_1' });

    await expect(execute()).rejects.toThrow('active legal hold');

    expect(request.status).toBe('approved');
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(tx.opsSupplier.updateMany).not.toHaveBeenCalled();
    expect(tx.opsGuestCheckIn.updateMany).not.toHaveBeenCalled();
    expect(auditService.audit).not.toHaveBeenCalled();
  });

  it('redacts both inquiry email columns and all linked structured client copies', async () => {
    const { execute, request, tx, auditService } = executionFixture({ subjectEmail: 'ANA@AYALA.TEST', eventId: null });
    await execute();
    expect(request.status).toBe('executed');
    const redactedEmail = 'redacted+privacy_priv_1@privacy.local';
    expect(tx.opsInquiry.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      OR: [{ email: { equals: 'ana@ayala.test', mode: 'insensitive' } }, { normalizedEmail: 'ana@ayala.test' }],
    } }));
    expect(tx.opsInquiry.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['inq_legacy'] } },
      data: expect.objectContaining({ email: redactedEmail, normalizedEmail: redactedEmail }),
    });
    expect(tx.opsEvent.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['evt_linked'] } }, data: { clientName: 'Redacted data subject' },
    });
    expect(tx.opsBillingStatement.updateMany).toHaveBeenCalledWith({
      where: { eventId: { in: ['evt_linked'] } },
      data: { clientName: 'Redacted data subject', clientContact: redactedEmail },
    });
    expect(tx.opsSupplier.updateMany).not.toHaveBeenCalled();
    expect(tx.opsGuestCheckIn.updateMany).not.toHaveBeenCalled();
    expect(auditService.audit).toHaveBeenCalledWith(undefined, 'Mys', expect.any(String), expect.any(Object), expect.objectContaining({ prisma: tx }));
    expect(auditService.audit).toHaveBeenCalledWith(
      undefined,
      'Mys',
      'Privacy redaction receipt: event-lifecycle',
      expect.objectContaining({
        affectedType: 'privacy_owner_redaction_receipt',
        metadata: expect.objectContaining({
          owner: 'event-lifecycle', outcome: 'completed', surfaces: ['inquiry', 'event_client_copy'], touchedRecords: 2,
        }),
      }),
      expect.objectContaining({ prisma: tx, correlationId: 'privacy:priv_1:owner:event-lifecycle' }),
    );
  });

  it('delegates client redaction writes through owner capabilities in the execution transaction', async () => {
    const { execute, tx, lifecyclePrivacy, commercialPrivacy, identityPrivacy } = executionFixture({ subjectEmail: 'ANA@AYALA.TEST', eventId: null });
    const lifecycle = vi.spyOn(lifecyclePrivacy, 'redactClient');
    const commercial = vi.spyOn(commercialPrivacy, 'redactClientBilling');
    const identity = vi.spyOn(identityPrivacy, 'redactApprovalIdentity');

    await execute();

    expect(lifecycle).toHaveBeenCalledWith(
      { email: 'ana@ayala.test', redactedEmail: 'redacted+privacy_priv_1@privacy.local', eventId: null },
      tx,
    );
    expect(commercial).toHaveBeenCalledWith(
      { eventIds: ['evt_linked'], redactedEmail: 'redacted+privacy_priv_1@privacy.local' },
      tx,
    );
    expect(identity).toHaveBeenCalledWith(
      { email: 'ana@ayala.test', redactedEmail: 'redacted+privacy_priv_1@privacy.local', role: OpsUserRole.Client },
      tx,
    );
  });

  it('erases AI triage advice about the erased inquiries and reports it as its own owner receipt', async () => {
    const { execute, tx, auditService } = executionFixture({ subjectEmail: 'ANA@AYALA.TEST', eventId: null });
    tx.opsAiApprovalRecord.findMany.mockImplementation((async ({ where }: { where: { featureName?: string } }) => (where.featureName ? [{ id: 'rec_1', aiAuditLogId: 'aia_req_1' }] : [])) as never);
    tx.opsAiAuditLog.findMany.mockResolvedValue([{ id: 'aia_req_1', sanitizedPayload: { message: 'We need a venue' } }]);

    await execute();

    expect(tx.opsAiApprovalRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { featureName: 'FR-AI-01', OR: [{ sourceDispatchId: { startsWith: 'inquiry-triage:inq_legacy:' } }] },
    }));
    expect(tx.opsAiApprovalRecord.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['rec_1'] } } });
    expect(tx.opsAiAuditLog.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { sanitizedPayload: { _erased: 'erased-for-privacy' } },
    }));
    expect(JSON.stringify(auditService.audit.mock.calls)).toContain('platform-ops');
  });

  it('limits client matching to the requested event when one was selected', async () => {
    const { execute, tx } = executionFixture();
    await execute();
    expect(tx.opsInquiry.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ events: { some: { id: 'evt_sample' } } }),
    }));
  });

  it('redacts supplier applications and contacts without touching client or guest namesakes', async () => {
    const { execute, tx, auditService } = executionFixture({ subjectType: 'supplier', eventId: null });
    await execute();
    expect(tx.opsSupplierApplication.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'redacted+privacy_priv_1@privacy.local', normalizedEmail: 'redacted+privacy_priv_1@privacy.local', phone: '' }),
    }));
    expect(tx.opsApprovalRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ role: 'supplier' }) }));
    expect(tx.opsInquiry.findMany).not.toHaveBeenCalled();
    expect(tx.opsGuestFeedback.updateMany).not.toHaveBeenCalled();
    expect(auditService.audit).toHaveBeenCalledWith(
      undefined,
      'Mys',
      'Privacy redaction receipt: commercial',
      expect.objectContaining({ metadata: expect.objectContaining({ owner: 'commercial', outcome: 'completed' }) }),
      expect.objectContaining({ prisma: tx, correlationId: 'privacy:priv_1:owner:commercial' }),
    );
  });

  it('redacts a guest only inside the selected event even if an email was also supplied', async () => {
    const { execute, tx, auditService } = executionFixture({ subjectType: 'guest' });
    tx.opsGuestRosterEntry.findMany.mockResolvedValue([{ id: 'roster_subject' }]);
    await execute();
    expect(tx.opsGuestCheckIn.updateMany).toHaveBeenCalledWith({
      where: { eventId: 'evt_sample', rosterEntryId: 'roster_subject' }, data: { guestName: 'Redacted guest' },
    });
    expect(tx.opsGuestFeedback.updateMany).not.toHaveBeenCalled();
    expect(tx.opsInquiry.findMany).not.toHaveBeenCalled();
    expect(tx.opsSupplier.updateMany).not.toHaveBeenCalled();
    expect(auditService.audit).toHaveBeenCalledWith(
      'evt_sample',
      'Mys',
      'Privacy redaction receipt: operations',
      expect.objectContaining({ metadata: expect.objectContaining({ owner: 'operations', outcome: 'completed' }) }),
      expect.objectContaining({ prisma: tx, correlationId: 'privacy:priv_1:owner:operations' }),
    );
  });

  it('leaves an unsupported subject type deletion approved', async () => {
    const { execute, request } = executionFixture({ subjectType: 'unrecognized' });
    await expect(execute()).rejects.toThrow('not supported');
    expect(request.status).toBe('approved');
  });

  it('does not declare client deletion complete while a native account still identifies the subject', async () => {
    const { execute, request, tx } = executionFixture();
    tx.opsUser.findFirst.mockResolvedValue({ id: 'usr_subject', role: OpsUserRole.Client });
    await expect(execute()).rejects.toThrow('submit an account erasure request');
    expect(request.status).toBe('approved');
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(tx.opsUser.updateMany).not.toHaveBeenCalled();
  });

  it('keeps an account erasure pending when no native account matches', async () => {
    const { execute, request, tx } = executionFixture({ subjectType: 'account' });
    await expect(execute()).rejects.toThrow('No native account matches');
    expect(request.status).toBe('approved');
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
  });

  it('refuses to erase a staff account through a subject privacy request', async () => {
    const { execute, request, tx, auditService } = executionFixture({ subjectType: 'account' });
    tx.opsUser.findFirst.mockResolvedValue({ id: 'usr_staff', role: OpsUserRole.PmcmAdmin });
    await expect(execute()).rejects.toBeInstanceOf(ForbiddenException);
    expect(request.status).toBe('approved');
    expect(tx.opsUser.updateMany).not.toHaveBeenCalled();
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(auditService.audit).not.toHaveBeenCalled();
  });

  it.each(['namesakes', 'feedback', 'unlinked check-in'])(
    'keeps guest deletion approved without writes or audit when identity is unsafe: %s', async (reason) => {
      const { execute, request, tx, auditService } = executionFixture({ subjectType: 'guest' });
      tx.opsGuestRosterEntry.findMany.mockResolvedValue(reason === 'namesakes'
        ? [{ id: 'roster_subject' }, { id: 'roster_namesake' }] : [{ id: 'roster_subject' }]);
      if (reason === 'feedback') tx.opsGuestFeedback.findFirst.mockResolvedValue({ id: 'feedback_unlinked' });
      if (reason === 'unlinked check-in') tx.opsGuestCheckIn.findFirst.mockResolvedValue({ id: 'check_in_unlinked' });

      await expect(execute()).rejects.toThrow(/unique roster identity|individual record review/i);

      expect(request.status).toBe('approved');
      expect(tx.opsGuestRosterEntry.update).not.toHaveBeenCalled();
      expect(tx.opsGuestCheckIn.updateMany).not.toHaveBeenCalled();
      expect(tx.opsGuestFeedback.updateMany).not.toHaveBeenCalled();
      expect(tx.opsGuestFeedbackMedia.updateMany).not.toHaveBeenCalled();
      expect(auditService.audit).not.toHaveBeenCalled();
    },
  );

  it('does not mark an unmatched guest request executed', async () => {
    const { execute, request, tx } = executionFixture({ subjectType: 'guest' });
    tx.opsGuestCheckIn.updateMany.mockResolvedValue({ count: 0 });
    tx.opsGuestFeedback.updateMany.mockResolvedValue({ count: 0 });
    tx.opsGuestFeedbackMedia.updateMany.mockResolvedValue({ count: 0 });
    await expect(execute()).rejects.toThrow('No supported records matched');
    expect(request.status).toBe('approved');
  });

  it('exports only the subject-matched records, writes nothing to owners, and audits counts without record contents', async () => {
    const { execute, request, tx, auditService } = executionFixture({ requestType: 'access', subjectEmail: 'ANA@AYALA.TEST', eventId: null });
    const eventDate = new Date('2026-11-01T00:00:00.000Z');
    const createdAt = new Date('2026-09-01T00:00:00.000Z');
    tx.opsInquiry.findMany.mockResolvedValueOnce([{
      id: 'inq_legacy', clientName: 'Ana Reyes', companyName: 'Ayala', email: 'ana@ayala.test', eventName: 'Gala', eventType: 'gala',
      eventDate, clientType: 'corporate', source: 'referral', referralDetails: '', message: 'Gala planning notes', status: 'accepted',
      privacyConsentAccepted: true, privacyNoticeVersion: 'v1', marketingConsentAccepted: false, createdAt,
    }]);
    tx.opsEvent.findMany
      .mockResolvedValueOnce([{ id: 'evt_linked' }])
      .mockResolvedValueOnce([{ id: 'evt_linked', clientName: 'Ana Reyes', eventName: 'Gala', eventDate, status: 'planning', clientPortalStatus: 'active', archived: false, createdAt }]);
    tx.opsBillingStatement.findMany.mockResolvedValueOnce([{
      id: 'bill_1', eventId: 'evt_linked', number: 'INV-1', clientName: 'Ana Reyes', clientContact: 'ana@ayala.test', eventName: 'Gala',
      eventDate: null, totalAmount: 100, status: 'sent', sentAt: null, generatedAt: createdAt,
    }]);
    tx.opsConformeCommsDraft.findMany.mockResolvedValueOnce([{ id: 'draft_1', inquiryId: 'inq_legacy', subject: 'Your conforme', body: 'Hi Ana, a reminder to sign', createdAt, approval: { status: 'approved' } }]);

    const result = await execute();

    expect(result.status).toBe('executed');
    expect(result.export?.sections.map((section) => section.surface)).toEqual(['inquiry', 'event', 'billing_client_copy', 'ai_client_message_drafts']);
    expect(JSON.stringify(result.export)).toContain('Hi Ana, a reminder to sign');
    expect(JSON.stringify(result.export)).toContain('Gala planning notes');
    expect(tx.opsInquiry.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      OR: [{ email: { equals: 'ana@ayala.test', mode: 'insensitive' } }, { normalizedEmail: 'ana@ayala.test' }],
    } }));
    expect(tx.opsBillingStatement.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { eventId: { in: ['evt_linked'] } } }));
    expect(tx.opsSupplier.findMany).not.toHaveBeenCalled();
    expect(tx.opsGuestCheckIn.findMany).not.toHaveBeenCalled();
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(tx.opsEvent.updateMany).not.toHaveBeenCalled();
    expect(tx.opsUser.updateMany).not.toHaveBeenCalled();
    expect(JSON.stringify(auditService.audit.mock.calls)).not.toContain('Gala planning notes');
    expect(auditService.audit).toHaveBeenCalledWith(
      undefined,
      'Mys',
      'Privacy export receipt: event-lifecycle',
      expect.objectContaining({
        affectedType: 'privacy_owner_export_receipt',
        metadata: expect.objectContaining({ owner: 'event-lifecycle', outcome: 'completed', touchedRecords: 2 }),
      }),
      expect.objectContaining({ prisma: tx, correlationId: 'privacy:priv_1:export:event-lifecycle' }),
    );
  });

  it('exports a guest only from the selected event', async () => {
    const { execute, tx } = executionFixture({ subjectType: 'guest', requestType: 'access' });
    tx.opsGuestFeedback.findMany.mockResolvedValueOnce([]);
    await execute();
    expect(tx.opsGuestCheckIn.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: 'evt_sample', guestName: { equals: 'Ana Reyes', mode: 'insensitive' } },
    }));
    expect(tx.opsInquiry.findMany).not.toHaveBeenCalled();
    expect(tx.opsUser.findFirst).not.toHaveBeenCalled();
  });

  it('rejects export execution from unverified actors before opening a transaction', async () => {
    const { service, request, rootPrisma } = executionFixture({ requestType: 'access' });
    await expect(service.executeRequest(request.id, {}, { ...verifiedActor, verified: false })).rejects.toBeInstanceOf(ForbiddenException);
    expect(rootPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('erases a native client account with its client surfaces in one transaction, revokes its sessions and deletes its device rows', async () => {
    const { execute, request, tx, auditService } = executionFixture({ subjectType: 'account' });
    tx.opsUser.findFirst.mockResolvedValue({ id: 'usr_ana', role: OpsUserRole.Client });

    const result = await execute();

    expect(result.status).toBe('executed');
    expect(request.status).toBe('executed');
    expect(tx.opsInquiry.updateMany).toHaveBeenCalled();
    expect(tx.opsUser.updateMany).toHaveBeenCalledWith({
      where: { id: 'usr_ana', email: { equals: 'ana@ayala.test', mode: 'insensitive' } },
      data: expect.objectContaining({
        name: 'Redacted account',
        email: 'redacted+privacy_priv_1@privacy.local',
        permanentLockout: true,
        twoFactorSecret: null,
        sessionVersion: { increment: 1 },
      }),
    });
    expect(String(tx.opsUser.updateMany.mock.calls[0][0].data.password)).toMatch(/^erased:/);
    expect(tx.opsPasswordResetToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr_ana' } });
    expect(tx.opsEmailChangeRequest.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr_ana' } });
    expect(tx.opsUserSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr_ana' } });
    expect(auditService.audit).toHaveBeenCalledWith(
      'evt_sample',
      'Mys',
      'Privacy redaction receipt: identity-access',
      expect.objectContaining({ metadata: expect.objectContaining({ owner: 'identity-access', surfaces: ['approval_request', 'account'], touchedRecords: 2 }) }),
      expect.objectContaining({ prisma: tx, correlationId: 'privacy:priv_1:owner:identity-access' }),
    );
  });

  it('does not erase an account twice when an executed request is submitted again', async () => {
    const { execute, tx, request } = executionFixture({ subjectType: 'account' });
    tx.opsUser.findFirst.mockResolvedValue({ id: 'usr_ana', role: OpsUserRole.Client });
    await execute();
    await expect(execute()).rejects.toThrow('must be approved before execution');
    expect(tx.opsUser.updateMany).toHaveBeenCalledTimes(1);
    expect(request.status).toBe('executed');
  });

  it('blocks account erasure while a legal hold on the account role is active', async () => {
    const { execute, request, tx } = executionFixture({ subjectType: 'account' });
    tx.opsUser.findFirst.mockResolvedValue({ id: 'usr_ana', role: OpsUserRole.Client });
    tx.opsPrivacyLegalHold.findFirst.mockResolvedValueOnce({ id: 'hold_1' });
    await expect(execute()).rejects.toThrow('active legal hold');
    expect(tx.opsPrivacyLegalHold.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ subjectType: 'client' }),
    }));
    expect(request.status).toBe('approved');
    expect(tx.opsUser.updateMany).not.toHaveBeenCalled();
  });

  it('corrects the subject identity and contact copies in one transaction and audits only changed field names', async () => {
    const { service, request, tx, auditService } = executionFixture({ requestType: 'correction', subjectEmail: 'ANA@AYALA.TEST', eventId: null });
    const result = await service.executeRequest(request.id, { correction: { name: 'Ana R. Reyes', email: 'Ana.New@Ayala.test' } }, verifiedActor);

    expect(result.status).toBe('executed');
    expect(result.export).toBeNull();
    expect(tx.opsInquiry.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['inq_legacy'] } },
      data: { clientName: 'Ana R. Reyes', email: 'ana.new@ayala.test', normalizedEmail: 'ana.new@ayala.test' },
    });
    expect(tx.opsEvent.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['evt_linked'] } }, data: { clientName: 'Ana R. Reyes' } });
    expect(tx.opsBillingStatement.updateMany).toHaveBeenCalledWith({
      where: { eventId: { in: ['evt_linked'] } },
      data: { clientName: 'Ana R. Reyes', clientContact: 'ana.new@ayala.test' },
    });
    expect(tx.opsApprovalRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ role: 'client' }),
      data: { name: 'Ana R. Reyes', email: 'ana.new@ayala.test' },
    }));
    expect(tx.opsSupplier.updateMany).not.toHaveBeenCalled();
    expect(tx.opsUser.updateMany).not.toHaveBeenCalled();
    expect(auditService.audit).toHaveBeenCalledWith(
      undefined,
      'Mys',
      'Privacy correction receipt: event-lifecycle',
      expect.objectContaining({
        affectedType: 'privacy_owner_correction_receipt',
        metadata: expect.objectContaining({ owner: 'event-lifecycle', changedFields: ['name', 'email'], touchedRecords: 2 }),
      }),
      expect.objectContaining({ prisma: tx, correlationId: 'privacy:priv_1:correction:event-lifecycle' }),
    );
    const audited = JSON.stringify(auditService.audit.mock.calls);
    expect(audited).not.toContain('Ana R. Reyes');
    expect(audited).not.toContain('ana.new@ayala.test');
  });

  it('corrects a native account row only when the account subject is the requested identity', async () => {
    const { service, request, tx } = executionFixture({ requestType: 'correction', subjectType: 'account', subjectEmail: 'ana@ayala.test', eventId: null });
    tx.opsUser.findFirst.mockResolvedValueOnce({ id: 'usr_ana', role: OpsUserRole.Client }).mockResolvedValueOnce(null);

    await service.executeRequest(request.id, { correction: { email: 'ana.new@ayala.test' } }, verifiedActor);

    expect(tx.opsUser.updateMany).toHaveBeenCalledWith({
      where: { id: 'usr_ana', email: { equals: 'ana@ayala.test', mode: 'insensitive' } },
      data: { email: 'ana.new@ayala.test', sessionVersion: { increment: 1 } },
    });
    expect(request.status).toBe('executed');
  });

  it.each([
    ['a PMCM admin account', { id: 'usr_staff', role: OpsUserRole.PmcmAdmin }, 'Staff and non-subject accounts'],
    ['a coordinator account', { id: 'usr_coord', role: OpsUserRole.Coordinator }, 'Staff and non-subject accounts'],
  ])('refuses to correct %s through a subject privacy request', async (_label, account, message) => {
    const { service, request, tx, auditService } = executionFixture({ requestType: 'correction', subjectType: 'account' });
    tx.opsUser.findFirst.mockResolvedValue(account);

    await expect(service.executeRequest(request.id, { correction: { name: 'Staff Name' } }, verifiedActor)).rejects.toThrow(message);
    expect(request.status).toBe('approved');
    expect(tx.opsUser.updateMany).not.toHaveBeenCalled();
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(auditService.audit).not.toHaveBeenCalled();
  });

  it('rejects client correction when the identity has a native account and the account subject was not used', async () => {
    const { service, request, tx } = executionFixture({ requestType: 'correction' });
    tx.opsUser.findFirst.mockResolvedValue({ id: 'usr_ana', role: OpsUserRole.Client });

    await expect(service.executeRequest(request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor))
      .rejects.toThrow('submit the correction against the account subject');
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
  });

  it('corrects a guest only inside the request event, atomically, and audits field names without values', async () => {
    const { service, request, tx, auditService, advisoryLockKeys } = executionFixture({ requestType: 'correction', subjectType: 'guest' });
    const result = await service.executeRequest(
      request.id, { correction: { name: 'Ana R. Reyes', email: 'Ana.Guest@Example.test' } }, verifiedActor,
    );

    const subject = { eventId: 'evt_sample', guestName: { equals: 'Ana Reyes', mode: 'insensitive' } };
    expect(result).toMatchObject({ status: 'executed', export: null });
    expect(tx.opsGuestRosterEntry.updateMany).toHaveBeenCalledWith({
      where: subject,
      data: { guestName: 'Ana R. Reyes', normalizedName: 'ana r. reyes', email: 'ana.guest@example.test' },
    });
    expect(tx.opsGuestCheckIn.updateMany).toHaveBeenCalledWith({ where: subject, data: { guestName: 'Ana R. Reyes' } });
    expect(tx.opsGuestFeedback.updateMany).toHaveBeenCalledWith({ where: subject, data: { guestName: 'Ana R. Reyes' } });
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(tx.opsApprovalRequest.updateMany).not.toHaveBeenCalled();
    expect(tx.opsUser.findFirst).not.toHaveBeenCalled();
    expect(advisoryLockKeys.length).toBeGreaterThan(1);
    expect(auditService.audit).toHaveBeenCalledWith(
      'evt_sample', 'Mys', 'Privacy correction receipt: operations',
      expect.objectContaining({
        affectedType: 'privacy_owner_correction_receipt',
        metadata: expect.objectContaining({ owner: 'operations', changedFields: ['name', 'email'], touchedRecords: 3 }),
      }),
      expect.objectContaining({ prisma: tx, correlationId: 'privacy:priv_1:correction:operations' }),
    );
    const audited = JSON.stringify(auditService.audit.mock.calls);
    expect(audited).not.toContain('Ana R. Reyes');
    expect(audited).not.toContain('ana.guest@example.test');

    await expect(service.executeRequest(request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor))
      .rejects.toThrow('must be approved before execution');
    expect(tx.opsGuestRosterEntry.updateMany).toHaveBeenCalledTimes(1);
  });

  it('keeps a guest correction approved without writes while a legal hold covers the guest or the event scope is missing', async () => {
    const held = executionFixture({ requestType: 'correction', subjectType: 'guest' });
    held.tx.opsPrivacyLegalHold.findFirst.mockResolvedValueOnce({ id: 'hold_guest' });
    await expect(held.service.executeRequest(held.request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor))
      .rejects.toThrow('active legal hold');
    expect(held.tx.opsPrivacyLegalHold.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ subjectType: 'guest', subjectName: 'ana reyes' }),
    }));
    expect(held.request.status).toBe('approved');
    expect(held.tx.opsGuestRosterEntry.updateMany).not.toHaveBeenCalled();
    expect(held.tx.opsGuestCheckIn.updateMany).not.toHaveBeenCalled();

    const unscoped = executionFixture({ requestType: 'correction', subjectType: 'guest', eventId: null });
    await expect(unscoped.service.executeRequest(unscoped.request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor))
      .rejects.toThrow('name and event scope');
    expect(unscoped.tx.opsGuestRosterEntry.updateMany).not.toHaveBeenCalled();
  });

  it('rejects unknown or empty patches and patches on non-correction requests before any write', async () => {
    const unknownField = executionFixture({ requestType: 'correction' });
    await expect(unknownField.service.executeRequest(
      unknownField.request.id,
      { correction: { name: 'Ana', role: 'pmcm-admin' } as never },
      verifiedActor,
    )).rejects.toThrow('valid name or email');

    const empty = executionFixture({ requestType: 'correction' });
    await expect(empty.service.executeRequest(empty.request.id, { correction: {} }, verifiedActor)).rejects.toThrow('valid name or email');

    const deletionWithPatch = executionFixture();
    await expect(deletionWithPatch.service.executeRequest(deletionWithPatch.request.id, { correction: { name: 'Ana' } }, verifiedActor))
      .rejects.toThrow('only accepted for correction requests');
    expect(deletionWithPatch.tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(unknownField.tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(empty.tx.opsInquiry.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a corrected email already used by another native account without writing', async () => {
    const { service, request, tx } = executionFixture({ requestType: 'correction', eventId: null });
    tx.opsUser.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'usr_other', role: OpsUserRole.Client });

    await expect(service.executeRequest(request.id, { correction: { email: 'taken@ayala.test' } }, verifiedActor))
      .rejects.toThrow('already uses the corrected email');
    expect(request.status).toBe('approved');
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
    expect(tx.opsUser.updateMany).not.toHaveBeenCalled();
  });

  it('keeps a correction pending when no supported records match and never blocks a second run', async () => {
    const { service, request, tx } = executionFixture({ requestType: 'correction', eventId: null });
    tx.opsInquiry.findMany.mockResolvedValueOnce([]);
    tx.opsEvent.findMany.mockResolvedValueOnce([]);
    tx.opsApprovalRequest.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.executeRequest(request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor))
      .rejects.toThrow('remains pending');
    expect(request.status).toBe('approved');
  });

  it('does not apply a correction twice when an executed request is submitted again', async () => {
    const { service, request, tx } = executionFixture({ requestType: 'correction', eventId: null });
    await service.executeRequest(request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor);
    await expect(service.executeRequest(request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor))
      .rejects.toThrow('must be approved before execution');
    expect(tx.opsInquiry.updateMany).toHaveBeenCalledTimes(1);
  });

  it('blocks a correction while a legal hold on the subject is active', async () => {
    const { service, request, tx } = executionFixture({ requestType: 'correction', eventId: null });
    tx.opsPrivacyLegalHold.findFirst.mockResolvedValueOnce({ id: 'hold_1' });
    await expect(service.executeRequest(request.id, { correction: { name: 'Ana R. Reyes' } }, verifiedActor))
      .rejects.toThrow('active legal hold');
    expect(request.status).toBe('approved');
    expect(tx.opsInquiry.updateMany).not.toHaveBeenCalled();
  });
});

describe('PrivacyOperationsService requester notices', () => {
  function reviewFixture(source: string) {
    const request = {
      id: 'priv_7', eventId: null, subjectType: 'client', subjectEmail: 'ana@ayala.test', subjectName: 'Ana Reyes',
      requestType: PrivacyRequestType.Correction, status: 'submitted', requestNotes: '', reviewReason: '', executionNotes: '',
      createdBy: 'Ana Reyes', reviewedBy: null, reviewedAt: null, executedBy: null, executedAt: null,
      dueAt: new Date('2026-12-07T00:00:00.000Z'), assignedTo: null, source,
      createdAt: new Date('2026-11-07T00:00:00.000Z'), updatedAt: new Date('2026-11-07T00:00:00.000Z'),
    };
    const tx = {
      opsPrivacyRequest: {
        findUnique: vi.fn(async () => request),
        updateMany: vi.fn(async () => ({ count: 1 })),
        findUniqueOrThrow: vi.fn(async () => ({ ...request, status: 'rejected' })),
      },
    };
    const notifications = { write: vi.fn(async () => undefined) };
    const service = new PrivacyOperationsService(
      { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) } as never,
      { audit: vi.fn(async () => undefined) } as never,
      undefined,
      new LifecyclePrivacyRedactorService(),
      new CommercialPrivacyRedactorService(),
      new OperationsPrivacyRedactorService(),
      new IdentityPrivacyRedactorService(),
      new AiInquiryRecords(),
      notifications,
    );
    return { service, tx, notifications };
  }

  it('tells a self-service requester that PMCM closed their request, linking to their Privacy page, without PMCM reasons', async () => {
    const { service, tx, notifications } = reviewFixture('self_service');

    await service.reviewRequest('priv_7', { status: 'rejected', reviewReason: 'internal: duplicate of priv_3' }, verifiedActor);

    expect(notifications.write).toHaveBeenCalledWith(
      {
        eventId: undefined,
        recipient: 'ana@ayala.test',
        message: 'PMCM closed your correction request without action. Message PMCM if you need more detail.',
        channel: undefined,
        idempotencyKey: 'privacy-request-rejected:priv_7',
        action: { kind: 'privacy_request', requestId: 'priv_7' },
      },
      expect.objectContaining({ prisma: tx }),
    );
  });

  it('sends nothing for a request PMCM logged on someone\'s behalf', async () => {
    const { service, notifications } = reviewFixture('pmcm_logged');

    await service.reviewRequest('priv_7', { status: 'approved' }, verifiedActor);

    expect(notifications.write).not.toHaveBeenCalled();
  });
});
