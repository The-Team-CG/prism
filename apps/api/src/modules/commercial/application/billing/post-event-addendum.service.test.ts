import { ConflictException, ForbiddenException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OpsUserRole } from '@prism/kernel/event-core';
import { EventAccessPolicyService, type AuditWriter, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { PrepareAddendumInput } from '@prism/types';
import { PostEventAddendumService } from './post-event-addendum.service';

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-12T02:00:00Z')); });
afterEach(() => { vi.useRealTimers(); });

const pmcm: ResolvedEventOpsActor = { id: 'pmcm-1', role: OpsUserRole.PmcmAdmin, email: 'pmcm@example.test', name: 'Mys Sandico', explicit: true, verified: true };
const client: ResolvedEventOpsActor = { id: 'client-1', role: OpsUserRole.Client, email: 'client@example.test', name: 'JL Botor', explicit: true, verified: true };
const approval: PrepareAddendumInput = { approver: { mark: { kind: 'typed', name: 'Mys Sandico' }, title: 'CEO & Founder' } };
const signature = { mark: { kind: 'typed' as const, name: 'JL Botor' }, representativeName: 'JL Botor', designation: 'President', companyAddress: 'C2 Building, Taguig City' };

/** An ended event whose conforme carried VAT, with in-memory charges and addenda. */
function harness() {
  const event = {
    id: 'evt_1', inquiryId: 'inq_ABC123', eventName: 'Year End Party', eventDate: new Date('2026-12-10T00:00:00Z'), clientName: 'JL Botor',
    actualEndedAt: new Date('2026-12-10T22:00:00Z'), contractVatAmount: 12000, contractTotal: 112000, clientPortalStatus: 'unlocked',
    inquiry: { email: 'client@example.test', clientName: 'JL Botor', companyName: 'HIMAP' },
  };
  const charges: Array<Record<string, any>> = [
    { id: 'c1', eventId: 'evt_1', description: 'Extra hour of sound', amount: 5000, status: 'pending', addendumId: null, waiverReason: null, createdAt: new Date(1) },
    { id: 'c2', eventId: 'evt_1', description: 'Late venue exit', amount: 3000, status: 'waived', addendumId: null, waiverReason: 'Goodwill', createdAt: new Date(2) },
  ];
  const addenda: Array<Record<string, any>> = [];
  const matches = (row: Record<string, any>, where: Record<string, any>) => Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && 'in' in value) return (value.in as unknown[]).includes(row[key]);
    return row[key] === value;
  });
  const tx = {
    $executeRaw: vi.fn(async () => 0),
    opsEvent: { findUnique: vi.fn(async () => event) },
    opsPmcmPaymentDetails: { findUnique: vi.fn(async () => null) },
    opsAdditionalBilling: {
      findMany: vi.fn(async ({ where }: { where: Record<string, any> }) => charges.filter((row) => matches(row, where))),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
        const hits = charges.filter((row) => matches(row, where));
        hits.forEach((row) => Object.assign(row, data));
        return { count: hits.length };
      }),
    },
    opsPostEventAddendum: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, any> }) => [...addenda].reverse().find((row) => matches(row, where)) ?? null),
      findMany: vi.fn(async () => [...addenda]),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => addenda.find((row) => row.id === where.id) ?? null),
      findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => addenda.find((row) => row.id === where.id)!),
      create: vi.fn(async ({ data }: { data: Record<string, any> }) => {
        const row = { statementId: null, billingSourceId: null, completedAt: null, createdAt: new Date('2026-12-11T01:00:00Z'), ...data };
        addenda.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => Object.assign(addenda.find((row) => row.id === where.id)!, data)),
    },
  };
  const prisma = { ...tx, $transaction: async (work: (t: typeof tx) => Promise<unknown>) => work(tx) };
  const audit = { write: vi.fn(async () => undefined) } as unknown as AuditWriter;
  const notifications = { write: vi.fn(async () => undefined) };
  const billing = { issueForPostEventAddendum: vi.fn(async () => null) };
  const service = new PostEventAddendumService(prisma as never, new EventAccessPolicyService(audit), billing as never, audit, notifications as never);
  return { service, charges, addenda, billing, notifications };
}

describe('PostEventAddendumService (UAT CON-4)', () => {
  it('groups the open charges and waivers on one addendum signed by PMCM, billing only the charges with VAT', async () => {
    const { service, charges, notifications } = harness();

    const addendum = await service.prepare('evt_1', approval, pmcm);

    expect(addendum.document).toMatchObject({
      purpose: 'post_event', number: expect.stringMatching(/^CF-\d{4}-ABC123-P1$/),
      lines: [{ label: 'Extra hour of sound', amount: 5000, waived: false }, { label: 'Late venue exit', amount: 3000, waived: true, detail: 'Waived: Goodwill' }],
      subtotal: 5000, vatAmount: 600, total: 5600,
    });
    expect(addendum.signatures).toEqual([expect.objectContaining({ actorRole: 'pmcm', title: 'CEO & Founder' })]);
    expect(charges.every((charge) => charge.addendumId === addendum.id)).toBe(true);
    expect(notifications.write).toHaveBeenCalledOnce();
  });

  it('replaces a version the client has not signed, and refuses to send one with nothing on it', async () => {
    const { service, addenda } = harness();
    const first = await service.prepare('evt_1', approval, pmcm);
    const second = await service.prepare('evt_1', approval, pmcm);

    expect(addenda.map((row) => row.status)).toEqual(['withdrawn', 'awaiting_client']);
    expect(second.versionNumber).toBe(first.versionNumber + 1);
    expect(second.document.lines).toHaveLength(2);

    const empty = harness();
    empty.charges.splice(0);
    await expect(empty.service.prepare('evt_1', approval, pmcm)).rejects.toBeInstanceOf(ConflictException);
  });

  it("completes on the client's signature: bills the charges and issues the supplementary statement", async () => {
    const { service, charges, billing } = harness();
    const prepared = await service.prepare('evt_1', approval, pmcm);

    await expect(service.sign('evt_1', prepared.id, { ...signature, versionNumber: 1, documentSha256: 'f'.repeat(64) }, client, {})).rejects.toBeInstanceOf(ConflictException);
    const signed = await service.sign('evt_1', prepared.id, { ...signature, versionNumber: 1, documentSha256: prepared.documentSha256 }, client, { ip: '203.0.113.7' });

    expect(signed.status).toBe('completed');
    expect(signed.signatures.map((row) => [row.actorRole, row.actorName, row.title])).toEqual([['pmcm', 'Mys Sandico', 'CEO & Founder'], ['client', 'JL Botor', 'President']]);
    expect(charges.map((charge) => charge.status)).toEqual(['billed', 'waived']);
    expect(billing.issueForPostEventAddendum).toHaveBeenCalledWith(prepared.id);
  });

  it('prints the addendum as a PDF with the billed charge, the waived one and the total due', async () => {
    const { service } = harness();
    const prepared = await service.prepare('evt_1', approval, pmcm);
    const { fileName, pdf } = await service.pdf('evt_1', prepared.id, client);
    const text = pdf.toString('latin1');
    expect(fileName).toBe(`${prepared.document.number}.pdf`);
    for (const expected of ['POST-EVENT ADDENDUM TO THE CONFORME', 'PHP 5,000.00', 'WAIVED PHP 3,000.00', 'TOTAL DUE', 'PHP 5,600.00', 'CONFORME']) expect(text).toContain(expected);
  });

  it('lets only the primary client contact sign, and only PMCM send', async () => {
    const { service } = harness();
    await expect(service.prepare('evt_1', approval, client)).rejects.toBeInstanceOf(ForbiddenException);
    const prepared = await service.prepare('evt_1', approval, pmcm);
    const sign = { ...signature, versionNumber: 1, documentSha256: prepared.documentSha256 };
    await expect(service.sign('evt_1', prepared.id, sign, { ...client, id: 'other', email: 'other@example.test' }, {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.sign('evt_1', prepared.id, sign, pmcm, {})).rejects.toBeInstanceOf(ForbiddenException);
  });
});
