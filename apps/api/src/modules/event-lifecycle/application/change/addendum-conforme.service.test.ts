import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OpsUserRole } from '@prism/kernel/event-core';
import { EventAccessPolicyService, type AuditWriter, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { PrismaService } from '@prism/kernel/database';
import type { CommercialAddendumImpactWriter } from '@prism/contexts/commercial';
import type { NotificationOutboxWriter } from '@prism/contexts/platform-ops';
import type { AddendumPlannedImpacts, PrepareAddendumInput } from '@prism/types';
import { AddendumConformeService } from './addendum-conforme.service';
import { sha256 } from './addendum-conforme-document';

// Fixtures are dated 2026-10-19 (the addendum is issued the day before).
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-19T09:00:00.000Z'));
});

afterEach(() => vi.useRealTimers());

const actor = (role: ResolvedEventOpsActor['role'], id: string, email: string, verified = true): ResolvedEventOpsActor => ({
  id, role, email, name: `${role} ${id}`, explicit: true, verified,
});
const primaryClient = actor(OpsUserRole.Client, 'client-primary', 'client@example.test');
const otherClient = actor(OpsUserRole.Client, 'client-other', 'other@example.test');
const pmcm = actor(OpsUserRole.PmcmAdmin, 'pmcm-1', 'pmcm@example.test');
const metadata = { ip: '203.0.113.7', userAgent: 'vitest' };
const approval: PrepareAddendumInput = { approver: { mark: { kind: 'typed', name: 'Mys Sandico' }, title: 'CEO & Founder', phone: '0917 8344978' } };
const clientSignature = { mark: { kind: 'typed' as const, name: 'JL Botor' }, representativeName: 'JL Botor', designation: 'President', companyAddress: 'C2 Building, Taguig City' };

const storedPlan: AddendumPlannedImpacts = {
  financialDelta: 16800,
  billing: { billingSourceId: 'billing_source_1', baselineTotalAmount: 112000, baselineLineItems: [{ label: 'Package', amount: 112000 }] },
  quotes: [{ quoteId: 'quote_1', baselineAmount: 20, targetAmount: 35 }],
};

type HarnessOptions = {
  billingSourceId?: string | null;
  addendumStatus?: 'pending' | 'effective' | 'withdrawn';
  plannedImpacts?: AddendumPlannedImpacts | null;
  applyError?: Error;
};

function harness({ billingSourceId = 'billing_source_1', addendumStatus = 'pending', plannedImpacts = storedPlan, applyError }: HarnessOptions = {}) {
  // The signed conforme carried 12% VAT: 100,000 + 12,000.
  const event = {
    id: 'evt_1', inquiryId: 'inq_ABC123', clientName: 'Client Person', eventName: 'Launch', eventDate: new Date('2026-12-10T00:00:00Z'),
    archived: false, status: 'planning', clientPortalStatus: 'unlocked', contractSubtotal: 100000, contractVatAmount: 12000, contractTotal: 112000,
    inquiry: { email: 'client@example.test', clientName: 'Client Person', companyName: 'HIMAP' },
  };
  const addendum = {
    id: 'addendum_1', eventId: 'evt_1', versionNumber: 2, title: 'Add stage lighting', summary: 'Extra rig', financialDelta: 15000,
    comparison: {
      contract: [{ key: 'lighting', before: null, after: { id: 'lighting', label: 'Stage lighting', amount: 15000 } }],
      quotes: [{ key: 'quote_1', before: { id: 'quote_1', amount: 20 }, after: { id: 'quote_1', amount: 35 } }],
    },
    event,
  };
  // The addendum row is stateful: the pending -> effective transition and the withdrawal both go through updateMany.
  const addendumState: { status: string; plannedImpacts: unknown; effectiveAt: Date | null } = { status: addendumStatus, plannedImpacts, effectiveAt: null };
  const executions: Array<Record<string, any>> = [];
  const signatures: Array<Record<string, any>> = [];
  const view = (execution: Record<string, any>) => ({ ...execution, signatures: signatures.filter((s) => s.executionId === execution.id), event, addendum: { ...addendumState } });
  const tx = {
    $queryRaw: vi.fn(async () => [{ id: 'locked' }]),
    opsAddendum: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; eventId: string } }) => {
        if (where.id !== addendum.id || where.eventId !== addendum.eventId) return null;
        const existing = executions.find((e) => e.addendumId === addendum.id);
        return { ...addendum, ...addendumState, conformeExecution: existing ? view(existing) : null };
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; status: string }; data: Record<string, any> }) => {
        if (where.id !== addendum.id || where.status !== addendumState.status) return { count: 0 };
        Object.assign(addendumState, data);
        return { count: 1 };
      }),
    },
    opsConformeExecution: { findFirst: vi.fn(async () => null) },
    opsEvent: { update: vi.fn(async ({ data }: { data: Record<string, any> }) => Object.assign(event, data)) },
    opsAddendumConformeExecution: {
      create: vi.fn(async ({ data }: { data: Record<string, any> }) => {
        executions.push({ ...data, createdAt: new Date(), completedAt: null, billingSourceId: null });
        return executions[executions.length - 1];
      }),
      findUnique: vi.fn(async ({ where }: { where: { addendumId: string } }) => {
        const found = executions.find((e) => e.addendumId === where.addendumId);
        return found ? view(found) : null;
      }),
      findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => view(executions.find((e) => e.id === where.id)!)),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => {
        const found = executions.find((e) => e.id === where.id)!;
        Object.assign(found, data);
        return view(found);
      }),
    },
    opsAddendumImpact: {
      findFirst: vi.fn(async ({ where }: { where: { addendumId: string; targetType: string } }) =>
        billingSourceId && where.addendumId === addendum.id && where.targetType === 'billing_source' ? { targetId: billingSourceId } : null),
      createMany: vi.fn(async ({ data }: { data: unknown[] }) => ({ count: data.length })),
    },
    opsAddendumConformeSignature: {
      create: vi.fn(async ({ data }: { data: Record<string, any> }) => {
        signatures.push({ title: null, phone: null, companyAddress: null, mark: null, ...data, signedAt: new Date() });
        return signatures[signatures.length - 1];
      }),
    },
  };
  const prisma = { ...tx, $transaction: async (work: (t: typeof tx) => Promise<unknown>) => work(tx) };
  const commercial: CommercialAddendumImpactWriter = {
    preview: vi.fn(async () => storedPlan),
    apply: vi.fn(async () => {
      if (applyError) throw applyError;
      return [];
    }),
    recordConformeExecution: vi.fn(async () => ({ billingSourceId: 'billing_source_1' })),
  };
  const audit = { write: vi.fn(async () => undefined) } as unknown as AuditWriter;
  const notifications = { write: vi.fn(async () => undefined) } as unknown as NotificationOutboxWriter;
  const service = new AddendumConformeService(
    prisma as unknown as PrismaService, new EventAccessPolicyService(audit), audit, notifications, commercial,
  );
  const signInput = () => ({ ...clientSignature, versionNumber: 2, documentSha256: executions[0]!.documentSha256 as string });
  return { service, commercial, executions, signatures, tx, signInput, addendumState, event };
}

describe('AddendumConformeService request', () => {
  it('builds the addendum in the conforme format, signed by PMCM, with VAT and the new total; a repeat returns it unchanged', async () => {
    const { service, executions, tx } = harness();

    const first = await service.requestExecution('evt_1', 'addendum_1', approval, pmcm);
    const replay = await service.requestExecution('evt_1', 'addendum_1', approval, pmcm);

    expect(first).toMatchObject({ addendumId: 'addendum_1', versionNumber: 2, status: 'awaiting_client' });
    expect(first.document).toMatchObject({
      kind: 'addendum', purpose: 'change', number: 'CF-2026-ABC123-A2',
      lines: [{ label: 'Lighting', detail: 'Added: Stage lighting (PHP 15,000)', amount: null }, { label: 'Price change', amount: 15000 }],
      previousTotal: 112000, subtotal: 15000, vatAmount: 1800, total: 16800, newTotal: 128800,
    });
    expect(first.signatures).toEqual([expect.objectContaining({ actorRole: 'pmcm', title: 'CEO & Founder', phone: '0917 8344978', mark: approval.approver.mark })]);
    // Supplier quote lines are PMCM cost data and never reach the signed document.
    expect(JSON.stringify(first.document)).not.toMatch(/quote|supplier/i);
    expect(first.documentSha256).toBe(sha256(executions[0]!.documentContent));
    expect(replay).toEqual(first);
    expect(tx.opsAddendumConformeExecution.create).toHaveBeenCalledTimes(1);
  });

  it('prints the addendum as a PDF in the conforme layout, for PMCM and the client but not a supplier', async () => {
    const { service } = harness();
    await service.requestExecution('evt_1', 'addendum_1', approval, pmcm);

    const { fileName, pdf } = await service.pdf('evt_1', 'addendum_1', primaryClient);
    const text = pdf.toString('latin1');
    expect(fileName).toBe('CF-2026-ABC123-A2.pdf');
    for (const expected of ['ADDENDUM TO THE CONFORME: ADD STAGE LIGHTING', 'PHP 15,000.00', '12% VAT', 'CHANGE TO THE TOTAL', 'PHP 16,800.00', 'PHP 112,000.00 -> PHP 128,800.00']) expect(text).toContain(expected);
    await expect(service.pdf('evt_1', 'addendum_1', actor(OpsUserRole.Supplier, 'supplier-1', 'client@example.test'))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it.each([OpsUserRole.Client, OpsUserRole.Supplier, OpsUserRole.Coordinator, OpsUserRole.Guest])('rejects %s actors without touching data', async (role) => {
    const { service, tx } = harness();

    await expect(service.requestExecution('evt_1', 'addendum_1', approval, actor(role, 'someone', 'client@example.test'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.opsAddendumConformeExecution.create).not.toHaveBeenCalled();
  });

  it('refuses to send a withdrawn addendum', async () => {
    const { service, tx } = harness({ addendumStatus: 'withdrawn', plannedImpacts: null });

    await expect(service.requestExecution('evt_1', 'addendum_1', approval, pmcm)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.opsAddendumConformeExecution.create).not.toHaveBeenCalled();
  });
});

describe('AddendumConformeService signing', () => {
  it("completes on the client's signature: applies the stored plan once, links the billing trace and moves the signed totals", async () => {
    const { service, commercial, signInput, executions, signatures, addendumState, event } = harness();
    await service.requestExecution('evt_1', 'addendum_1', approval, pmcm);

    const completed = await service.signAsClient('evt_1', 'addendum_1', signInput(), primaryClient, metadata);

    expect(completed).toMatchObject({ status: 'completed', completedAt: '2026-10-19T09:00:00.000Z' });
    expect(completed.signatures.map((signature) => signature.actorRole)).toEqual(['pmcm', 'client']);
    expect(addendumState).toMatchObject({ status: 'effective', effectiveAt: new Date('2026-10-19T09:00:00.000Z') });
    expect(commercial.apply).toHaveBeenCalledWith({ eventId: 'evt_1', addendumId: 'addendum_1', versionNumber: 2, plan: storedPlan }, expect.objectContaining({ correlationId: 'addendum_1' }));
    expect(commercial.recordConformeExecution).toHaveBeenCalledWith(expect.objectContaining({ billingSourceId: 'billing_source_1', executionId: executions[0]!.id }), expect.anything());
    expect(event).toMatchObject({ contractSubtotal: 115000, contractVatAmount: 13800, contractTotal: 128800 });
    // Identity and request evidence come from the verified actor; the printed name, designation and address from the signer.
    expect(signatures[1]).toMatchObject({ actorId: 'client-primary', actorRole: 'client', actorName: 'JL Botor', title: 'President', actorEmail: 'client@example.test' });
    expect(signatures[1]!.ipHash).toMatch(/^[a-f0-9]{64}$/);

    // A repeat changes nothing; another account cannot sign over it.
    await expect(service.signAsClient('evt_1', 'addendum_1', signInput(), primaryClient, metadata)).resolves.toMatchObject({ status: 'completed' });
    expect(commercial.apply).toHaveBeenCalledTimes(1);
    expect(signatures).toHaveLength(2);
  });

  it('leaves the billing trace empty when the addendum has no billing line, and never re-applies a legacy effective plan', async () => {
    const noLine = harness({ billingSourceId: null, plannedImpacts: { financialDelta: 0, billing: null, quotes: [] } });
    await noLine.service.requestExecution('evt_1', 'addendum_1', approval, pmcm);
    await noLine.service.signAsClient('evt_1', 'addendum_1', noLine.signInput(), primaryClient, metadata);
    expect(noLine.commercial.recordConformeExecution).not.toHaveBeenCalled();

    const legacy = harness({ addendumStatus: 'effective', plannedImpacts: null });
    await legacy.service.requestExecution('evt_1', 'addendum_1', approval, pmcm);
    await legacy.service.signAsClient('evt_1', 'addendum_1', legacy.signInput(), primaryClient, metadata);
    expect(legacy.commercial.apply).not.toHaveBeenCalled();
    expect(legacy.addendumState.effectiveAt).toBeNull();
  });

  it('keeps the addendum waiting when the stored plan no longer matches billing or quotes', async () => {
    const { service, signInput, executions } = harness({ applyError: new ConflictException('stale plan') });
    await service.requestExecution('evt_1', 'addendum_1', approval, pmcm);

    await expect(service.signAsClient('evt_1', 'addendum_1', signInput(), primaryClient, metadata)).rejects.toBeInstanceOf(ConflictException);
    expect(executions[0]!.status).toBe('awaiting_client');
  });

  it.each([
    ['another client', otherClient],
    ['a supplier', actor(OpsUserRole.Supplier, 'supplier-1', 'client@example.test')],
    ['PMCM admin', pmcm],
    ['an unverified client', { ...primaryClient, verified: false }],
  ])('rejects a signature by %s', async (_label, who) => {
    const { service, signInput, signatures } = harness();
    await service.requestExecution('evt_1', 'addendum_1', approval, pmcm);

    await expect(service.signAsClient('evt_1', 'addendum_1', signInput(), who, metadata)).rejects.toBeInstanceOf(ForbiddenException);
    expect(signatures).toHaveLength(1);
  });

  it('refuses to sign a withdrawn addendum, a closed event, or a version that is no longer the one shown', async () => {
    const withdrawn = harness();
    await withdrawn.service.requestExecution('evt_1', 'addendum_1', approval, pmcm);
    withdrawn.addendumState.status = 'withdrawn';
    await expect(withdrawn.service.signAsClient('evt_1', 'addendum_1', withdrawn.signInput(), primaryClient, metadata)).rejects.toBeInstanceOf(ConflictException);

    const closed = harness();
    await closed.service.requestExecution('evt_1', 'addendum_1', approval, pmcm);
    Object.assign(closed.event, { archived: true, status: 'archived' });
    await expect(closed.service.signAsClient('evt_1', 'addendum_1', closed.signInput(), primaryClient, metadata)).rejects.toBeInstanceOf(BadRequestException);

    const stale = harness();
    await stale.service.requestExecution('evt_1', 'addendum_1', approval, pmcm);
    await expect(stale.service.signAsClient('evt_1', 'addendum_1', { ...stale.signInput(), documentSha256: 'a'.repeat(64) }, primaryClient, metadata)).rejects.toBeInstanceOf(ConflictException);
    await expect(stale.service.signAsClient('evt_other', 'addendum_1', stale.signInput(), primaryClient, metadata)).rejects.toThrow('Addendum conforme not found');

    for (const run of [withdrawn, closed, stale]) {
      expect(run.signatures).toHaveLength(1);
      expect(run.commercial.apply).not.toHaveBeenCalled();
    }
  });
});
