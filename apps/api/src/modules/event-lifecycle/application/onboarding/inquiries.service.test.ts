import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OpsUserRole, WorkflowCommandService } from '@prism/kernel/event-core';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { InquiriesService, inquiryDeclinedMessage } from './inquiries.service';
import { mapInquirySummary } from './inquiry.mappers';

import { PRISM_PRIVACY_NOTICE_VERSION, buildConformeQuotation } from '@prism/types';
function inquiry(overrides: Record<string, unknown> = {}) {
  return {
    id: 'inq_existing',
    clientName: 'Ana Reyes',
    companyName: 'Ayala Corp',
    organizationKey: 'ayalacorp',
    email: 'ana@ayala.test',
    normalizedEmail: 'ana@ayala.test',
    mergedInto: null,
    eventName: 'Ayala Summit',
    eventType: 'Corporate',
    eventDate: new Date('2026-06-18T00:00:00.000Z'),
    clientType: 'Corporate',
    source: 'Website',
    referralDetails: '',
    loggedByRole: null,
    loggedByName: null,
    duplicateOfInquiryId: null,
    previousDeclinedInquiryId: null,
    previousDeclineReason: null,
    message: 'Planning inquiry',
    privacyConsentAccepted: true,
    privacyNoticeVersion: '2026-05-01',
    marketingConsentAccepted: false,
    status: 'new',
    acceptedAt: null,
    pendingAt: null,
    declinedAt: null,
    declineReason: null,
    conformeSentAt: null,
    conformeSignedAt: null,
    portalActivatedAt: null,
    portalInvitationStatus: 'not_sent',
    portalInvitationSentAt: null,
    portalInvitationOpenedAt: null,
    portalInvitationExpiresAt: null,
    followUpIntervalDays: 3,
    lastConformeReminderAt: null,
    createdAt: new Date('2026-05-01T00:00:00.000Z'),
    ...overrides,
  };
}

const invitedOutcome = { outcome: 'invited', sentAt: '2026-10-25T00:00:00.000Z', expiresAt: '2026-11-01T00:00:00.000Z' };

/** A conforme PMCM prepared for printing: 100,000 with 12% VAT. */
const preparedQuotation = buildConformeQuotation({
  number: 'CF-2026-EXIST', version: 1, issuedOn: '2026-11-23',
  client: { companyName: 'Acme', contactName: 'Client', email: 'client@example.test' },
  event: { name: 'Launch', date: '2027-03-01', venue: '' },
  proposal: { versionNumber: 1, title: 'Event management', option: null },
  categories: [{ category: 'Event management', subtotal: 100_000, items: [] }],
  payTo: [],
}, { vatEnabled: true, notes: [] });

function createService(
  existing = [inquiry()],
  accountProvisioning: { provision: (input: never) => Promise<unknown> } = { provision: vi.fn(async (_input: unknown) => invitedOutcome) },
  pastEvents: Array<{ eventName: string; eventDate: Date }> = [],
) {
  const nameChanges: Array<Record<string, unknown>> = [];
  const records: any[] = [...existing];
  const events: any[] = [];
  const documents: any[] = [];
  const notifications: any[] = [];
  const audits: any[] = [];
  const merges: any[] = [];
  const fileRequests: any[] = [];
  const conformeExecutions: any[] = [];
  const transaction = {
    $queryRaw: vi.fn(async () => []),
    opsInquiryCompanyNameChange: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { const row = { ...data, changedAt: new Date('2026-05-04T00:00:00.000Z') }; nameChanges.push(row); return row; }) },
    opsInquiryMerge: {
      create: vi.fn(async ({ data }) => {
        const source = records.find((item) => item.id === data.mergedInquiryId);
        const merge = { ...data, id: data.id, createdAt: new Date('2026-05-03T00:00:00.000Z') };
        if (source) source.mergedInto = merge;
        merges.push(merge);
        return merge;
      }),
    },
    opsEvent: {
      findFirst: vi.fn(async ({ where }: { where?: { inquiryId?: string } } = {}) => events.find((item) => item.inquiryId === where?.inquiryId) ?? null),
      create: vi.fn(async ({ data }) => { const row = { ...data }; events.push(row); return row; }),
      update: vi.fn(async ({ where, data }) => { const row = events.find((item) => item.id === where.id); Object.assign(row, data); return row; }),
    },
    opsPostEventDocument: { createMany: vi.fn(async () => ({ count: 2 })) },
    // PMCM keeps a file checklist for corporate events: a new corporate event starts with its requests.
    opsFileRequirementTemplate: {
      findUnique: vi.fn(async ({ where }: { where: { eventType: string } }) => (where.eventType === 'corporate'
        ? { id: 'frt_corporate', eventType: 'corporate', requirements: [{ key: 'guest_list', label: 'Guest list', ownerRole: 'client', visibleToRoles: ['pmcm-admin', 'client'], required: true, dueOffsetDays: 14 }] }
        : null)),
    },
    opsFileRequirement: {
      findMany: vi.fn(async () => fileRequests.map(({ key }) => ({ key }))),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { const row = { revision: 1, ...data }; fileRequests.push(row); return row; }),
    },
    opsBriefing: { findFirst: vi.fn(async () => null) },
    opsStoredObject: {
      findUnique: vi.fn(async ({ where }) => ({ id: where.id, eventId: events[0]?.id, usage: 'signed_conforme', lifecycleState: 'stored' })),
    },
    opsConformeExecution: {
      findFirst: vi.fn(async ({ where }) => conformeExecutions.find((row) => row.inquiryId === where.inquiryId && row.status === where.status) ?? null),
      update: vi.fn(async ({ where, data }) => Object.assign(conformeExecutions.find((row) => row.id === where.id), data)),
    },
    opsDocument: {
      create: vi.fn(async ({ data }) => { const row = { ...data }; documents.push(row); return row; }),
    },
    opsInquiry: {
      findUnique: vi.fn(async ({ where }) => records.find((item) => item.id === where.id) ?? null),
      findUniqueOrThrow: vi.fn(async ({ where }) => {
        const row = records.find((item) => item.id === where.id);
        if (!row) throw new Error('Inquiry not found');
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }) => {
        const row = records.find((item) => item.id === where.id);
        const dateMatches = (left: unknown, right: unknown) =>
          left === null || right === null ? left === right : left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
        if (
          !row || row.status !== where.status || row.conformeSignedAt !== where.conformeSignedAt ||
          !dateMatches(row.conformeSentAt, where.conformeSentAt) ||
          !dateMatches(row.lastConformeReminderAt, where.lastConformeReminderAt)
        ) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
      update: vi.fn(async ({ where, data }) => {
        const index = records.findIndex((item) => item.id === where.id);
        records[index] = { ...records[index], ...data };
        return records[index];
      }),
    },
  };
  const prisma = {
    opsInquiry: {
      findMany: vi.fn(async () => records),
      create: vi.fn(async ({ data }) => {
        const row = { ...inquiry(), ...data, createdAt: new Date('2026-05-02T00:00:00.000Z') };
        records.push(row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }) => records.find((item) => (where.id ? item.id === where.id : item.editTokenHash === where.editTokenHash)) ?? null),
      update: vi.fn(async ({ where, data }) => {
        const index = records.findIndex((item) => item.id === where.id);
        records[index] = { ...records[index], ...data };
        return records[index];
      }),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    opsEvent: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => pastEvents) },
    opsBillingSource: { create: vi.fn(), count: vi.fn() },
    opsBillingStatement: { create: vi.fn(), count: vi.fn() },
    $transaction: vi.fn(async (callback: (tx: typeof transaction) => Promise<unknown>) => callback(transaction)),
  };
  const auditWriter = { write: vi.fn(async (...entry: unknown[]) => audits.push(entry)) };
  const notificationOutboxWriter = { write: vi.fn(async (...entry: unknown[]) => notifications.push(entry)) };
  const service = new InquiriesService(
    prisma as any,
    auditWriter as any,
    notificationOutboxWriter as any,
    new WorkflowCommandService(),
    accountProvisioning as any,
    { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' },
  );
  return { service, records, notifications, audits, prisma, merges, accountProvisioning, nameChanges, transaction, conformeExecutions, events, fileRequests };
}

const pmcmActor = {
  id: 'pmcm_merge', role: OpsUserRole.PmcmAdmin, name: 'M. Reyes', email: 'm.reyes@pmcm.test',
  explicit: true, verified: true,
} satisfies ResolvedEventOpsActor;

const declineLead = 'About your inquiry for Ayala Summit. Thank you for thinking of PMCM. We can\'t take on Ayala Summit this time.';
const declineClose = 'We would welcome the chance to work with you on future events, so please reach out anytime.';
const declineGenericEmail = `${declineLead} ${declineClose}`;
const declineDateEmail = `${declineLead} We're not available on your requested date. ${declineClose}`;
const declineScopeEmail = `${declineLead} The event is outside the services we currently offer. ${declineClose}`;

describe('inquiryDeclinedMessage', () => {
  it.each([
    { declineReason: 'Date Unavailable', expected: declineDateEmail },
    { declineReason: 'Outside Service Scope', expected: declineScopeEmail },
    { declineReason: 'Budget Too Low', expected: declineGenericEmail },
    { declineReason: 'Prior Issue', expected: declineGenericEmail },
    { declineReason: 'Other', expected: declineGenericEmail },
    { declineReason: undefined, expected: declineGenericEmail },
  ])('writes the client copy for reason $declineReason', ({ declineReason, expected }) => {
    // UAT 3.7: PMCM's own words for "Other" stay internal; the client gets the generic copy.
    if (declineReason === 'Other') expect(inquiryDeclinedMessage('Ayala Summit', 'Other: Venue is outside Metro Manila')).toBe(declineGenericEmail);
    expect(inquiryDeclinedMessage('Ayala Summit', declineReason)).toBe(expected);
  });
});

describe('InquiriesService', () => {
  // Inquiry dates must be today or later in Manila; pin the calendar so the 2026 fixture dates stay ahead.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-01T04:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('logs a PMCM company name change with its reason and moves the inquiry to the new organization', async () => {
    const { service, records, nameChanges } = createService([inquiry({ id: 'inq_1', companyName: 'Acme Corp' })]);
    (service as any).prisma.$transaction = vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback({ ...(service as any).prisma, opsInquiryCompanyNameChange: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { const row = { ...data, changedAt: new Date() }; nameChanges.push(row); return row; }) } }));
    const change = await service.updateCompanyName('inq_1', { companyName: 'Acme Holdings', reason: 'Rebranded' }, pmcmActor);
    expect(change).toMatchObject({ fromName: 'Acme Corp', toName: 'Acme Holdings', reason: 'Rebranded', changedBy: 'M. Reyes' });
    expect(records[0]).toMatchObject({ companyName: 'Acme Holdings', organizationKey: 'acmeholdings' });
    await expect(service.updateCompanyName('inq_1', { companyName: 'Acme Holdings', reason: 'Again' }, pmcmActor)).rejects.toThrow('unchanged');
    await expect(service.updateCompanyName('inq_1', { companyName: 'X', reason: 'Y' }, { ...pmcmActor, role: OpsUserRole.Client })).rejects.toThrow('Only PMCM');
  });

  it('puts an inquiry on the bidding path with its status and clears the bid on return to the standard path', async () => {
    const { service, records } = createService([inquiry({ id: 'inq_1' })]);
    (service as any).prisma.$transaction = vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback((service as any).prisma));
    const bid = await service.setIntakePath('inq_1', { intakePath: 'bidding', bidStatus: 'submitted', bidDueAt: '2027-01-15' }, pmcmActor);
    expect(bid).toMatchObject({ intakePath: 'bidding', bidStatus: 'submitted', bidDueAt: '2027-01-15T00:00:00.000Z' });
    const standard = await service.setIntakePath('inq_1', { intakePath: 'standard', bidStatus: 'won' }, pmcmActor);
    expect(standard).toMatchObject({ intakePath: 'standard', bidStatus: null, bidDueAt: null });
    expect(records[0]).toMatchObject({ intakePath: 'standard', bidStatus: null });
    await expect(service.setIntakePath('inq_1', { intakePath: 'bidding', bidStatus: 'lost' }, { ...pmcmActor, role: OpsUserRole.Client })).rejects.toThrow('Only PMCM');
  });

  it('converts a won bid by accepting the inquiry, and leaves a lost bid for PMCM to close', async () => {
    const { service, records } = createService([inquiry({ id: 'inq_1', status: 'pending' })]);
    (service as any).prisma.$transaction = vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback((service as any).prisma));
    const accept = vi.spyOn(service, 'updateInquiryStatus').mockImplementation(async () => Object.assign(records[0], { status: 'accepted' }) as never);

    await service.setIntakePath('inq_1', { intakePath: 'bidding', bidStatus: 'lost' }, pmcmActor);
    expect(accept).not.toHaveBeenCalled();
    const won = await service.setIntakePath('inq_1', { intakePath: 'bidding', bidStatus: 'won' }, pmcmActor);
    expect(accept).toHaveBeenCalledWith('inq_1', { status: 'accepted' }, pmcmActor);
    expect(won).toMatchObject({ bidStatus: 'won', status: 'accepted' });
    await service.setIntakePath('inq_1', { intakePath: 'bidding', bidStatus: 'won' }, pmcmActor);
    expect(accept).toHaveBeenCalledTimes(1);
  });

  it('opens one pre-conforme workspace, limited to briefing and proposal once accepted, reuses it, and refuses declined or signed inquiries', async () => {
    const { service } = createService([inquiry({ id: 'inq_1', status: 'accepted' })]);
    const events: Array<Record<string, unknown>> = [];
    const statusById: Record<string, { status: string; conformeSignedAt: Date | null }> = { inq_1: { status: 'accepted', conformeSignedAt: null }, inq_declined: { status: 'declined', conformeSignedAt: null } };
    (service as any).prisma.$transaction = vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      opsInquiry: { findUnique: vi.fn(async ({ where }: { where: { id: string } }) => (statusById[where.id] ? { ...inquiry({ id: where.id }), ...statusById[where.id] } : null)) },
      opsEvent: {
        findFirst: vi.fn(async ({ where }: { where: { inquiryId: string } }) => events.find((event) => event.inquiryId === where.inquiryId) ?? null),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { events.push(data); return data; }),
      },
      opsPostEventDocument: { createMany: vi.fn(async () => ({ count: 2 })) },
      opsFileRequirementTemplate: { findUnique: vi.fn(async () => null) },
    }));
    const first = await service.ensurePreConformeWorkspace('inq_1', pmcmActor);
    const second = await service.ensurePreConformeWorkspace('inq_1', pmcmActor);
    expect(second.eventId).toBe(first.eventId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ clientPortalStatus: 'limited', status: 'briefing' });
    await expect(service.ensurePreConformeWorkspace('inq_declined', pmcmActor)).rejects.toThrow('before the conforme is signed');
    await expect(service.ensurePreConformeWorkspace('inq_1', { ...pmcmActor, role: OpsUserRole.Client })).rejects.toThrow('Only PMCM');
  });

  it('gives the submitter a 24-hour edit link that stops working once PMCM reviews the inquiry', async () => {
    const base = { privacyConsentAccepted: true, privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION, clientName: 'Ana', email: 'ana@acme.test', eventName: 'Gala 2027', eventDate: '2027-07-02', clientType: 'Corporate', message: 'Planning' };
    const { service, records, notifications } = createService([]);
    const created = await service.createInquiry(base);
    records[0].createdAt = new Date();
    expect(created.editToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(records[0].editTokenHash).not.toBe(created.editToken);
    expect(notifications.some(([entry]) => String((entry as { message: string }).message).includes(`/inquiry/edit?token=${created.editToken}`))).toBe(true);

    expect(await service.updatePublicEdit(created.editToken, { eventName: 'Gala 2027 (revised)' })).toMatchObject({ eventName: 'Gala 2027 (revised)' });
    records[0].status = 'pending';
    await expect(service.getPublicEdit(created.editToken)).rejects.toThrow('reviewed');
    records[0].status = 'new';
    records[0].createdAt = new Date(Date.now() - 25 * 3_600_000);
    await expect(service.getPublicEdit(created.editToken)).rejects.toThrow('24-hour edit window');
    await expect(service.getPublicEdit('x'.repeat(32))).rejects.toThrow('not valid');
  });

  it('refuses an event date before today in Manila, on submission and on the 24-hour edit', async () => {
    // 2026-06-01 06:00 Manila is still 2026-05-31 in UTC: Manila's today is the 1st.
    vi.setSystemTime(new Date('2026-05-31T22:00:00.000Z'));
    const base = { privacyConsentAccepted: true, privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION, clientName: 'Ana', email: 'ana@acme.test', eventName: 'Gala', clientType: 'Corporate', message: 'Planning' };
    const { service, records } = createService([]);
    await expect(service.createInquiry({ ...base, eventDate: '2026-05-31' })).rejects.toThrow('from today onward');
    expect(records).toHaveLength(0);
    const created = await service.createInquiry({ ...base, eventDate: '2026-06-01' });
    records[0].createdAt = new Date();
    await expect(service.updatePublicEdit(created.editToken, { eventDate: '2020-01-01' })).rejects.toThrow('from today onward');
  });

  it('tells PMCM when a client returns after more than a year without an event, and not for a recent client', async () => {
    const base = { privacyConsentAccepted: true, privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION, clientName: 'Ana', email: 'ana@acme.test', eventName: 'Gala 2027', eventDate: '2027-07-02', clientType: 'Corporate', message: 'Back again' };
    const dormant = createService([], undefined, [{ eventName: 'Gala 2024', eventDate: new Date('2024-06-01T00:00:00.000Z') }]);
    await dormant.service.createInquiry(base);
    expect(dormant.notifications.some(([entry]) => String((entry as { message: string }).message).startsWith('Returning client Ana: 1 past event, last "Gala 2024"'))).toBe(true);
    const recent = createService([], undefined, [{ eventName: 'Gala', eventDate: new Date(Date.now() - 30 * 86_400_000) }]);
    await recent.service.createInquiry(base);
    expect(recent.notifications.some(([entry]) => String((entry as { message: string }).message).startsWith('Returning client'))).toBe(false);
  });

  it('requires privacy consent for public inquiry creation', async () => {
    const { service } = createService([]);

    await expect(
      service.createInquiry({
        privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
        clientName: 'Mia Cruz',
        email: 'mia@example.test',
        eventName: 'Privacy Event',
        eventDate: '2026-07-01',
        clientType: 'Corporate',
        message: 'Planning inquiry',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('stores the optional room set-up preference as typed, and leaves it empty when the client skips it', async () => {
    const { service } = createService([]);
    const base = {
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      clientName: 'Setup Client',
      email: 'setup@example.test',
      eventName: 'Setup Night',
      eventDate: '2026-07-02',
      clientType: 'Corporate',
      message: 'Planning inquiry',
    };

    const withPreference = await service.createInquiry({ ...base, seatingArrangement: 'Banquet rounds', stagePosition: 'Centre', setupNotes: 'Sponsor wall behind the stage' });
    expect(withPreference).toMatchObject({ seatingArrangement: 'Banquet rounds', stagePosition: 'Centre', setupNotes: 'Sponsor wall behind the stage' });

    const skipped = await service.createInquiry({ ...base, email: 'skip@example.test' });
    expect(skipped).toMatchObject({ seatingArrangement: null, stagePosition: null, setupNotes: null });
  });

  it('saves a basic on-behalf inquiry as Pending Full Details until the missing fields are filled in', async () => {
    const { service } = createService([]);
    const pmcm = { id: 'pmcm_1', role: OpsUserRole.PmcmAdmin, name: 'Marco', email: 'marco@pmcm.test', explicit: true, verified: true } satisfies ResolvedEventOpsActor;

    const basic = await service.logInquiryOnBehalf(
      { privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION, clientName: 'Walk In Client', email: 'walkin@example.test', eventName: 'Walk In Product Launch', eventDate: '2026-07-10' },
      pmcm,
    );
    expect(basic).toMatchObject({ clientType: '', source: '', message: '' });
    expect(mapInquirySummary(basic)).toMatchObject({ pendingFullDetails: true });

    const completed = { ...basic, clientType: 'Corporate', source: 'BNI Referral', message: 'Client gave details at PMCM office' };
    expect(mapInquirySummary(completed)).toMatchObject({ pendingFullDetails: false });
  });

  it('blocks non-PMCM actors from logging inquiries on behalf of clients', async () => {
    const { service } = createService([]);

    await expect(
      service.logInquiryOnBehalf(
        {
          privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
          clientName: 'Walk In Client',
          email: 'walkin@example.test',
          eventName: 'Walk In Product Launch',
          eventDate: '2026-07-10',
          clientType: 'Corporate',
          message: 'Client gave details at PMCM office',
        },
        { id: 'client_1', role: OpsUserRole.Client, name: 'Ana Reyes', explicit: true, verified: true },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects caller-supplied PMCM identity before creating an inquiry on behalf', async () => {
    const { service, prisma } = createService([]);
    const input = {
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      clientName: 'Walk In Client',
      email: 'walkin@example.test',
      eventName: 'Walk In Product Launch',
      eventDate: '2026-07-10',
      clientType: 'Corporate',
      message: 'Client gave details at PMCM office',
    };

    await expect(service.logInquiryOnBehalf(
      input,
      { id: 'spoofed_admin', role: OpsUserRole.PmcmAdmin, name: 'Spoofed Admin', explicit: true, verified: false },
    )).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.opsInquiry.create).not.toHaveBeenCalled();

    await expect(service.logInquiryOnBehalf(input, undefined as unknown as ResolvedEventOpsActor))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.opsInquiry.create).not.toHaveBeenCalled();
  });

  it('persists the channel and real actor identity when logging an inquiry on behalf of a client', async () => {
    const { service, audits } = createService([]);

    const created = await service.logInquiryOnBehalf(
      {
        privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
        clientName: 'Walk In Client',
        email: 'walkin@example.test',
        eventName: 'Walk In Product Launch',
        eventDate: '2026-07-10',
        clientType: 'Corporate',
        source: 'BNI Referral',
        channel: 'Walk-In',
        message: 'Client gave details at PMCM office',
      },
      {
        id: 'pmcm_1',
        role: OpsUserRole.PmcmAdmin,
        name: 'Marco',
        email: 'marco@pmcm.test',
        explicit: true,
        verified: true,
      } satisfies ResolvedEventOpsActor,
    );

    expect((created as any).channel).toBe('Walk-In');
    expect((created as any).source).toBe('BNI Referral');
    expect((created as any).loggedByName).toBe('Marco');
    expect((created as any).loggedByRole).toBe(OpsUserRole.PmcmAdmin);
    expect(audits[0]?.[0]).toMatchObject({
      actor: 'Marco',
      actorRole: OpsUserRole.PmcmAdmin,
      actorEmail: 'marco@pmcm.test',
      metadata: { actorId: 'pmcm_1', source: 'BNI Referral' },
    });
  });

  it('links duplicate and previous declined inquiries by normalized email', async () => {
    const { service, audits } = createService([
      inquiry({ id: 'inq_same_window', eventDate: new Date('2026-07-01T00:00:00.000Z') }),
      inquiry({
        id: 'inq_declined',
        status: 'declined',
        declineReason: 'Date unavailable',
        declinedAt: new Date('2026-05-01T00:00:00.000Z'),
        eventDate: new Date('2026-04-01T00:00:00.000Z'),
      }),
    ]);

    const created = await service.createInquiry({
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      clientName: 'Ana Reyes',
      email: ' ANA@ayala.test ',
      eventName: 'Ayala Summit Follow-up',
      eventDate: '2026-07-08',
      clientType: 'Corporate',
      message: 'Second submission for same planning window',
      privacyConsentAccepted: true,
    });

    expect((created as any).normalizedEmail).toBe('ana@ayala.test');
    expect((created as any).duplicateOfInquiryId).toBe('inq_same_window');
    expect((created as any).previousDeclinedInquiryId).toBe('inq_declined');
    expect(audits[0]?.[0]).toMatchObject({ actor: 'System', actorRole: OpsUserRole.System });
  });

  it.each(['accepted', 'pending', 'declined'] as const)('records the verified actor for an inquiry %s transition', async (status) => {
    const { service, audits } = createService();
    const actor = {
      id: 'pmcm_2', role: OpsUserRole.PmcmAdmin, name: 'M. Reyes', email: 'm.reyes@pmcm.test',
      explicit: true, verified: true,
    } satisfies ResolvedEventOpsActor;

    await service.updateInquiryStatus('inq_existing', {
      status,
      ...(status === 'declined' ? { declineReason: 'Date conflict' } : {}),
    }, actor);

    const audit = audits.find(([input]) => (input as { actor?: string }).actor === 'M. Reyes')?.[0];
    expect(audit).toMatchObject({
      actor: 'M. Reyes',
      actorRole: OpsUserRole.PmcmAdmin,
      actorEmail: 'm.reyes@pmcm.test',
      metadata: { actorId: 'pmcm_2' },
    });
  });

  it('keeps a repeat inquiry but refuses to make it a second event while the first holds the date (UAT 3.6)', async () => {
    const { service, records, events } = createService([
      inquiry({ id: 'inq_first', eventName: 'Ayala Summit', status: 'accepted' }),
      inquiry({ id: 'inq_repeat', eventName: 'Ayala Summit again', duplicateOfInquiryId: 'inq_first' }),
    ]);

    await expect(service.updateInquiryStatus('inq_repeat', { status: 'accepted' }, pmcmActor))
      .rejects.toThrow('This inquiry repeats Ayala Summit (inq_first), which holds the date first');
    expect(records.find((row) => row.id === 'inq_repeat')).toMatchObject({ status: 'new' });
    expect(events).toHaveLength(0);
    // It can still be put on hold or declined.
    await expect(service.updateInquiryStatus('inq_repeat', { status: 'pending' }, pmcmActor)).resolves.toMatchObject({ status: 'pending' });

    // Once the first inquiry is declined, the date is free and the repeat may be accepted.
    records.find((row) => row.id === 'inq_first').status = 'declined';
    await expect(service.updateInquiryStatus('inq_repeat', { status: 'accepted' }, pmcmActor)).resolves.toMatchObject({ status: 'accepted' });
  });

  it("stores PMCM's words when an inquiry is declined as Other (UAT 3.7)", async () => {
    const { service, records, audits } = createService();
    await service.updateInquiryStatus('inq_existing', { status: 'declined', declineReason: 'Other', declineReasonDetail: 'Venue is outside Metro Manila' }, pmcmActor);
    expect(records[0]).toMatchObject({ status: 'declined', declineReason: 'Other: Venue is outside Metro Manila' });
    expect(audits.map(([input]) => input)).toContainEqual(expect.objectContaining({ action: 'Declined inquiry for Ana Reyes: Other: Venue is outside Metro Manila' }));
  });

  it.each([
    { label: 'without a reason', declineReason: undefined, auditAction: 'Declined inquiry for Ana Reyes with no reason given' },
    { label: 'with a reason', declineReason: 'Budget Too Low', auditAction: 'Declined inquiry for Ana Reyes: Budget Too Low' },
  ])('declines an inquiry $label and audits the outcome', async ({ declineReason, auditAction }) => {
    const { service, records, audits } = createService();

    await expect(service.updateInquiryStatus('inq_existing', { status: 'declined', declineReason }, pmcmActor))
      .resolves.toMatchObject({ status: 'declined' });

    expect(records[0]).toMatchObject({ status: 'declined', declineReason: declineReason ?? null });
    expect(audits.map(([input]) => input)).toContainEqual(expect.objectContaining({ action: auditAction }));
  });

  describe('client decline email', () => {
    it.each([
      { declineReason: undefined, message: declineGenericEmail },
      { declineReason: 'Date Unavailable', message: declineDateEmail },
      { declineReason: 'Outside Service Scope', message: declineScopeEmail },
    ])('queues one decline email to the client with the disclosed copy for reason $declineReason', async ({ declineReason, message }) => {
      const { service, notifications } = createService();

      await service.updateInquiryStatus('inq_existing', { status: 'declined', declineReason }, pmcmActor);

      expect(notifications).toHaveLength(1);
      expect(notifications[0][0]).toMatchObject({
        recipient: 'ana@ayala.test',
        channel: 'email',
        message,
        idempotencyKey: 'inquiry-declined:inq_existing',
      });
    });

    it.each(['Budget Too Low', 'Prior Issue', 'Other'])('sends the generic copy and does not disclose the internal reason %s', async (declineReason) => {
      const { service, notifications } = createService();

      await service.updateInquiryStatus('inq_existing', { status: 'declined', declineReason }, pmcmActor);

      expect(notifications[0][0].message).toBe(declineGenericEmail);
    });

    it('sends nothing again when the same inquiry is declined a second time, even with a new reason', async () => {
      const { service, notifications, records } = createService();

      await service.updateInquiryStatus('inq_existing', { status: 'declined', declineReason: 'Other' }, pmcmActor);
      await expect(service.updateInquiryStatus('inq_existing', { status: 'declined', declineReason: 'Date Unavailable' }, pmcmActor))
        .resolves.toMatchObject({ status: 'declined' });

      expect(notifications).toHaveLength(1);
      expect(records[0]).toMatchObject({ status: 'declined' });
    });

    it.each(['declined', 'pending', 'new'] as const)('refuses to move an inquiry with a signed conforme to %s and sends nothing', async (status) => {
      const signed = inquiry({ status: 'accepted', conformeSignedAt: new Date('2026-06-01T00:00:00.000Z') });
      const { service, notifications, records } = createService([signed]);

      await expect(service.updateInquiryStatus('inq_existing', { status, ...(status === 'declined' ? { declineReason: 'Other' as const } : {}) }, pmcmActor))
        .rejects.toThrow('signed conforme');
      await expect(service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmActor)).resolves.toMatchObject({ status: 'accepted' });

      expect(notifications).toHaveLength(0);
      expect(records[0]).toMatchObject({ status: 'accepted' });
    });

    it('refuses to decline a merged inquiry and sends nothing to its client', async () => {
      const { service, notifications } = createService([inquiry({ mergedInto: { id: 'merge_1' } })]);

      await expect(service.updateInquiryStatus('inq_existing', { status: 'declined', declineReason: 'Date Unavailable' }, pmcmActor))
        .rejects.toBeInstanceOf(ConflictException);

      expect(notifications).toHaveLength(0);
    });
  });

  it('records the verified actor for manual conforme reminders', async () => {
    const { service, audits } = createService([inquiry({
      status: 'accepted',
      conformeSentAt: new Date('2026-05-01T00:00:00.000Z'),
    })]);
    const actor = {
      id: 'pmcm_3', role: OpsUserRole.PmcmAdmin, name: 'A. Santos', email: 'a.santos@pmcm.test',
      explicit: true, verified: true,
    } satisfies ResolvedEventOpsActor;

    await service.sendConformeReminder('inq_existing', actor);

    expect(audits[0]?.[0]).toMatchObject({
      actor: 'A. Santos',
      actorRole: OpsUserRole.PmcmAdmin,
      actorEmail: 'a.santos@pmcm.test',
      metadata: { actorId: 'pmcm_3' },
    });
  });

  it('refuses a signed conforme before the client approves the proposal (UAT 5.2)', async () => {
    const { service, records, events } = createService([inquiry({ status: 'accepted' })]);
    events.push({ id: 'evt_existing', inquiryId: 'inq_existing', clientPortalStatus: 'limited', status: 'briefing', proposalClientStatus: 'pending', archived: false });

    await expect(service.uploadConforme('inq_existing', { fileName: 'signed-conforme.pdf', storageObjectId: 'obj_conforme' }, pmcmActor)).rejects.toThrow('after the proposal');

    expect(records[0].conformeSignedAt ?? null).toBeNull();
    expect(events[0]).toMatchObject({ clientPortalStatus: 'limited' });
  });

  it('does not fabricate an approved billing source when conforme is signed', async () => {
    const { service, prisma, events } = createService([inquiry({ status: 'accepted' })]);
    events.push({ id: 'evt_existing', inquiryId: 'inq_existing', clientPortalStatus: 'limited', status: 'planning', proposalClientStatus: 'approved', archived: false });

    await service.uploadConforme(
      'inq_existing',
      { fileName: 'signed-conforme.pdf' },
      { role: OpsUserRole.PmcmAdmin, name: 'PMCM Admin', explicit: true },
    );

    expect(prisma.opsBillingSource.create).not.toHaveBeenCalled();
    expect(prisma.opsBillingStatement.create).not.toHaveBeenCalled();
  });

  it('takes the signed amounts from the prepared conforme when its signed scan activates the event, and closes the in-app version', async () => {
    const { service, records, conformeExecutions, events } = createService([inquiry({ status: 'accepted' })]);
    events.push({ id: 'evt_existing', inquiryId: 'inq_existing', clientPortalStatus: 'limited', status: 'planning', proposalClientStatus: 'approved', archived: false });

    // A scan of nothing PMCM prepared has no amounts to bill from.
    await expect(service.uploadConforme('inq_existing', { fileName: 'signed-conforme.pdf', storageObjectId: 'obj_conforme' }, pmcmActor)).rejects.toThrow(/Prepare the conforme first/);
    expect(records[0].conformeSignedAt).toBeFalsy();

    conformeExecutions.push(
      { id: 'cfx_open', inquiryId: 'inq_existing', status: 'awaiting_client', document: preparedQuotation },
      { id: 'cfx_other', inquiryId: 'inq_other', status: 'awaiting_client', document: preparedQuotation },
    );
    await service.uploadConforme('inq_existing', { fileName: 'signed-conforme.pdf', storageObjectId: 'obj_conforme' }, pmcmActor);

    expect(records[0].conformeSignedAt).toBeInstanceOf(Date);
    expect(events[0]).toMatchObject({ clientPortalStatus: 'unlocked', contractSubtotal: 100_000, contractVatAmount: 12_000, contractTotal: 112_000 });
    expect(conformeExecutions.map((row) => row.status)).toEqual(['superseded', 'awaiting_client']);
  });

  it('rejects non-conforme document types before activating the portal', async () => {
    const { service, prisma } = createService([inquiry({ status: 'accepted' })]);

    await expect(service.uploadConforme(
      'inq_existing',
      { type: 'billing_statement', fileName: 'wrong.pdf' },
      { role: OpsUserRole.PmcmAdmin, name: 'PMCM Admin', explicit: true },
    )).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('uses the shared reminder-window claim so the scheduled sweep queues only once', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-24T12:00:00.000Z'));
    try {
      const { service, notifications } = createService([inquiry({
        status: 'accepted',
        conformeSentAt: new Date('2026-09-15T12:00:00.000Z'),
      })]);

      await service.runConformeReminderSweep();
      expect(notifications).toHaveLength(2);
      expect(notifications[0][0]).toMatchObject({ channel: 'email', idempotencyKey: expect.stringContaining('conforme-follow-up:inq_existing:') });
      expect(notifications[1][0]).toMatchObject({ channel: 'viber', idempotencyKey: expect.stringContaining('conforme-follow-up:inq_existing:') });

      await service.runConformeReminderSweep();
      expect(notifications).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('derives organization and triage fields server-side so a public payload cannot set them', async () => {
    const { service, records } = createService([]);
    const spoofed = {
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      clientName: 'Mia Cruz',
      companyName: 'Cruz Holdings',
      email: 'mia@example.test',
      eventName: 'Spoof Attempt',
      eventDate: '2026-07-01',
      clientType: 'Individual',
      message: 'Planning inquiry',
      privacyConsentAccepted: true,
      organizationKey: 'spoofed-org',
      mergedIntoInquiryId: 'inq_primary',
      duplicateOfInquiryId: 'inq_primary',
      highFit: true,
    };

    // A variable (not a literal) avoids excess-property checks; the service must still ignore the extra keys.
    const created = await service.createInquiry(spoofed);

    expect((created as any).organizationKey).toBe('cruzholdings');
    expect((created as any).mergedIntoInquiryId).toBeUndefined();
    expect(records[records.length - 1]).toMatchObject({ organizationKey: 'cruzholdings', duplicateOfInquiryId: null });
  });

  it('emails PMCM once per new inquiry with any duplicate or high-fit flag, and not for an inquiry PMCM logged itself', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-01T00:00:00.000Z'));
    try {
      const { service, notifications } = createService([inquiry({ eventDate: new Date('2026-06-18T00:00:00.000Z') })]);
      const pmcmEmails = () => notifications.filter(([input]) => input.recipient === 'pmcm-inquiry-desk').map(([input]) => input);

      // Same email within the 14-day window, corporate client with a named organization, event still ahead.
      await service.createInquiry({
        privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
        clientName: 'Ana Reyes', companyName: 'Ayala Corp', email: 'ana@ayala.test',
        eventName: 'Ayala Summit Follow-up', eventDate: '2026-07-01', clientType: 'Corporate',
        message: 'Second planning window', privacyConsentAccepted: true,
      });
      expect(pmcmEmails()).toEqual([expect.objectContaining({
        idempotencyKey: expect.stringMatching(/^inquiry-new:/),
        message: expect.stringMatching(/^New inquiry from Ana Reyes \(Ayala Corp\) for Ayala Summit Follow-up\. It looks like a high fit for PMCM\. It may repeat inquiry \S+, so check that one before replying\./),
      })]);

      notifications.length = 0;
      await service.createInquiry({
        privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
        clientName: 'Walk Client', email: 'walk@example.test', eventName: 'Quiet Party',
        eventDate: '2026-07-20', clientType: 'Individual', message: 'Small gathering', privacyConsentAccepted: true,
      });
      expect(pmcmEmails()).toEqual([expect.objectContaining({ message: 'New inquiry from Walk Client for Quiet Party. Review it in the PMCM inquiry log.' })]);

      notifications.length = 0;
      const pmcm = { id: 'pmcm_1', role: OpsUserRole.PmcmAdmin, name: 'Marco', email: 'marco@pmcm.test', explicit: true, verified: true } satisfies ResolvedEventOpsActor;
      await service.logInquiryOnBehalf({ privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION, clientName: 'Phone Client', email: 'phone@example.test', eventName: 'Phone Gala', eventDate: '2026-07-25' }, pmcm);
      expect(pmcmEmails()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('merges a same-organization inquiry into the primary, records history and audit, and blocks a repeat merge', async () => {
    const { service, records, merges, audits } = createService([
      inquiry({ id: 'inq_primary' }),
      inquiry({ id: 'inq_parallel', email: 'ben@ayala.test', normalizedEmail: 'ben@ayala.test', status: 'new' }),
    ]);

    const merge = await service.mergeInquiry('inq_primary', { sourceInquiryId: 'inq_parallel', reason: 'Same client company, second contact' }, pmcmActor);

    expect(merge).toMatchObject({
      primaryInquiryId: 'inq_primary',
      mergedInquiryId: 'inq_parallel',
      matchBasis: 'organization',
      actorRole: OpsUserRole.PmcmAdmin,
      actorName: 'M. Reyes',
    });
    expect(records.find((item) => item.id === 'inq_parallel')?.mergedInto).toBeTruthy();
    expect(audits.find(([input]) => (input as { affectedId?: string }).affectedId === 'inq_parallel')?.[0]).toMatchObject({
      actionType: 'update',
      metadata: { primaryInquiryId: 'inq_primary', matchBasis: 'organization' },
    });

    await expect(service.mergeInquiry('inq_primary', { sourceInquiryId: 'inq_parallel', reason: 'Again' }, pmcmActor))
      .rejects.toBeInstanceOf(ConflictException);
    expect(merges).toHaveLength(1);

    await expect(service.updateInquiryStatus('inq_parallel', { status: 'accepted' }, pmcmActor))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to merge inquiries that share neither an organization nor an email', async () => {
    const { service, merges } = createService([
      inquiry({ id: 'inq_primary' }),
      inquiry({ id: 'inq_unrelated', companyName: 'Other Co', organizationKey: 'otherco', email: 'x@other.test', normalizedEmail: 'x@other.test' }),
    ]);

    await expect(service.mergeInquiry('inq_primary', { sourceInquiryId: 'inq_unrelated', reason: 'Guess' }, pmcmActor))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(merges).toHaveLength(0);
  });

  it('blocks non-PMCM actors from merging inquiries', async () => {
    const { service, merges } = createService([
      inquiry({ id: 'inq_primary' }),
      inquiry({ id: 'inq_parallel', email: 'ben@ayala.test', normalizedEmail: 'ben@ayala.test' }),
    ]);
    const clientActor = { id: 'client_1', role: OpsUserRole.Client, name: 'Ana Reyes', explicit: true, verified: true } satisfies ResolvedEventOpsActor;

    await expect(service.mergeInquiry('inq_primary', { sourceInquiryId: 'inq_parallel', reason: 'Client trying' }, clientActor))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(merges).toHaveLength(0);
  });
});

describe('client portal invitation after acceptance', () => {
  const invitedOutcome = { outcome: 'invited', sentAt: '2026-10-25T00:00:00.000Z', expiresAt: '2026-11-01T00:00:00.000Z' };
  const pmcmAccepter = { id: 'usr_pmcm', role: OpsUserRole.PmcmAdmin, name: 'PMCM Admin', explicit: true, verified: true } as ResolvedEventOpsActor;
  const invitedPayload = { role: 'client', source: 'inquiry_acceptance', sourceId: 'inq_existing', actor: { id: 'usr_pmcm', name: 'PMCM Admin', role: 'pmcm-admin' } };

  it.each([
    // The invitation is an invited client's acceptance email; every other client gets one acceptance notice instead.
    ['a new login', invitedOutcome, { portalInvitationStatus: 'sent', portalInvitationSentAt: new Date(invitedOutcome.sentAt), portalInvitationExpiresAt: new Date(invitedOutcome.expiresAt) }, null],
    ['an account that already signs in', { outcome: 'existing_account' }, { portalInvitationStatus: 'opened', portalInvitationOpenedAt: expect.any(Date) }, 'Sign in with your existing P.R.I.S.M account'],
    ['a delivery failure', { outcome: 'delivery_failed' }, { portalInvitationStatus: 'not_sent', portalInvitationSentAt: null, portalInvitationExpiresAt: null }, 'PMCM will send you a link'],
    ['an account not yet approved', { outcome: 'account_not_active' }, { portalInvitationStatus: 'not_sent', portalInvitationSentAt: null, portalInvitationExpiresAt: null }, 'PMCM will send you a link'],
    ['a role conflict', { outcome: 'role_conflict' }, { portalInvitationStatus: 'not_sent', portalInvitationSentAt: null, portalInvitationExpiresAt: null }, 'PMCM will send you a link'],
  ])('accepting an inquiry provisions the client once and records %s', async (_label, outcome, expected, acceptanceNotice) => {
    const accountProvisioning = { provision: vi.fn(async (_input: unknown) => outcome) };
    const { service, records, notifications } = createService([inquiry({ status: 'pending' })], accountProvisioning);

    await service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmAccepter);

    expect(accountProvisioning.provision).toHaveBeenCalledOnce();
    expect(accountProvisioning.provision).toHaveBeenCalledWith(expect.objectContaining({
      email: 'ana@ayala.test', name: 'Ana Reyes', organization: 'Ayala Corp', ...invitedPayload,
    }));
    expect(records[0]).toMatchObject(expected);
    const clientNotices = notifications.filter(([input]) => input.recipient === 'ana@ayala.test').map(([input]) => input.message as string);
    expect(clientNotices).toEqual(acceptanceNotice ? [expect.stringContaining(acceptanceNotice)] : []);
  });

  it('accepting an inquiry opens a briefing-and-proposal portal, not the conforme (UAT 4.1)', async () => {
    const { service, records, events } = createService([inquiry({ status: 'pending' })]);

    await service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmAccepter);

    expect(events).toEqual([expect.objectContaining({ inquiryId: 'inq_existing', clientPortalStatus: 'limited', status: 'briefing' })]);
    // The conforme is sent after the proposal, so its reminder clock has not started.
    expect(records[0].conformeSentAt ?? null).toBeNull();
  });

  it('starts a new event with the file checklist for its kind, due relative to the event date', async () => {
    const { service, fileRequests } = createService([inquiry({ status: 'pending' })]);

    await service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmAccepter);
    await service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmAccepter);

    expect(fileRequests).toEqual([expect.objectContaining({ key: 'guest_list', label: 'Guest list', fromChecklist: 'corporate', dueOffsetDays: 14, isCustom: true })]);
  });

  it('a repeat accept provisions nothing and announces nothing new', async () => {
    const { service, accountProvisioning, notifications, audits } = createService([inquiry({ status: 'pending' })]);

    await service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmAccepter);
    const notificationsAfterFirst = notifications.length;
    const auditsAfterFirst = audits.length;
    await expect(service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmAccepter)).resolves.toMatchObject({ status: 'accepted' });

    expect(accountProvisioning.provision).toHaveBeenCalledOnce();
    expect(notifications).toHaveLength(notificationsAfterFirst);
    expect(audits).toHaveLength(auditsAfterFirst);
  });

  it('keeps the acceptance and records not sent when provisioning throws after commit', async () => {
    const accountProvisioning = { provision: vi.fn(async (_input: unknown) => { throw new Error('mail transport offline'); }) };
    const { service, records, audits } = createService([inquiry({ status: 'pending' })], accountProvisioning);

    await expect(service.updateInquiryStatus('inq_existing', { status: 'accepted' }, pmcmAccepter)).resolves.toMatchObject({ status: 'accepted' });

    expect(records[0]).toMatchObject({ status: 'accepted', portalInvitationStatus: 'not_sent' });
    expect(audits.map(([entry]) => entry)).toContainEqual(expect.objectContaining({
      actor: 'PMCM Admin',
      action: 'Client portal invitation could not be issued after the inquiry was accepted',
    }));
  });

  it('allows a PMCM resend for an accepted inquiry whose conforme is not signed yet', async () => {
    const { service, accountProvisioning } = createService([inquiry({ status: 'accepted' })]);

    await expect(service.resendClientPortalInvitation('inq_existing', pmcmAccepter))
      .resolves.toMatchObject({ outcome: invitedOutcome, inquiry: { id: 'inq_existing', portalInvitationStatus: 'sent' } });

    expect(accountProvisioning.provision).toHaveBeenCalledWith(expect.objectContaining(invitedPayload));
  });

  it('refuses a resend for an inquiry that PMCM has not accepted, and sends nothing', async () => {
    const { service, accountProvisioning } = createService([inquiry({ status: 'pending' })]);

    await expect(service.resendClientPortalInvitation('inq_existing', pmcmAccepter)).rejects.toBeInstanceOf(ConflictException);

    expect(accountProvisioning.provision).not.toHaveBeenCalled();
  });

  it('does not send a client invitation when a stored conforme activates the portal', async () => {
    const { service, accountProvisioning, records, events, conformeExecutions } = createService([inquiry({ status: 'accepted' })]);
    events.push({ id: 'evt_existing', inquiryId: 'inq_existing', clientPortalStatus: 'limited', status: 'planning', proposalClientStatus: 'approved', archived: false });
    conformeExecutions.push({ id: 'cfx_open', inquiryId: 'inq_existing', status: 'awaiting_client', document: preparedQuotation });
    const actor = { role: OpsUserRole.PmcmAdmin, name: 'PMCM Admin', explicit: true, verified: true, id: 'usr_pmcm' };

    await service.uploadConforme('inq_existing', { fileName: 'signed-conforme.pdf', storageObjectId: 'obj_conforme' }, actor as ResolvedEventOpsActor);

    expect(records[0]).toMatchObject({ conformeSignedAt: expect.any(Date), portalInvitationStatus: 'not_sent' });
    expect(accountProvisioning.provision).not.toHaveBeenCalled();
  });
});
