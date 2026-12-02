import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrepareConformeInput } from '@prism/types';
import { ConformeSigningService } from './conforme-signing.service';

const clientActor = { actorId: 'client-user', actorRole: 'client', actorName: 'Client Person', actorEmail: 'client@example.test' };
const pmcmActor = { actorId: 'pmcm-user', actorRole: 'pmcm-admin', actorName: 'Mys Sandico', actorEmail: 'pmcm@example.test' };
const mark = { kind: 'drawn' as const, strokes: [[[0.1, 0.5], [0.4, 0.2], [0.8, 0.6]] as Array<[number, number]>] };
const prepareInput: PrepareConformeInput = { vatEnabled: true, notes: ['Crew meals by the client'], approver: { mark, title: 'CEO & Founder', phone: '0917 8344978' } };
const clientSignature = { mark: { kind: 'typed' as const, name: 'JL Botor' }, representativeName: 'JL Botor', designation: 'President', companyAddress: 'C2 Building, Bonifacio Global City' };

/** An in-memory inquiry, event and conforme store behind the transaction client the service uses. */
function createFixture() {
  const inquiry = {
    id: 'inq_1', status: 'accepted', normalizedEmail: 'client@example.test', email: 'client@example.test', clientName: 'Client Person',
    companyName: 'HIMAP', eventName: 'Year End Party', eventDate: new Date('2026-12-10T00:00:00Z'), conformeSignedAt: null as Date | null, conformeSentAt: null as Date | null,
  };
  const event: Record<string, unknown> = { id: 'evt_1', inquiryId: inquiry.id };
  const executions: Array<Record<string, unknown>> = [];
  const signatures: Array<Record<string, unknown>> = [];
  const withSignatures = (execution: Record<string, unknown> | undefined) => execution && ({ ...execution, inquiry, signatures: signatures.filter((signature) => signature.executionId === execution.id) });
  const latest = () => [...executions].sort((a, b) => (b.templateVersion as number) - (a.templateVersion as number))[0];
  const tx = {
    $queryRaw: vi.fn(async () => [{ id: 'locked' }]),
    opsInquiry: {
      findUnique: vi.fn(async () => inquiry),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(inquiry, data)),
    },
    opsConformeExecution: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => withSignatures(executions.find((execution) => execution.id === where.id)) ?? null),
      findFirst: vi.fn(async () => withSignatures(latest()) ?? null),
      findMany: vi.fn(async ({ where }: { where: { status: string } }) => executions.filter((execution) => execution.status === where.status).map(withSignatures)),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        executions.push({ ...data, eventId: null, createdAt: new Date('2026-11-23T01:00:00Z'), completedAt: null });
        return data;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => Object.assign(executions.find((execution) => execution.id === where.id)!, data)),
    },
    opsConformeSignature: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        signatures.push({ title: null, phone: null, companyAddress: null, signedAt: new Date('2026-11-23T02:00:00Z'), ...data });
        return data;
      }),
      findFirst: vi.fn(async () => null),
    },
    opsEvent: {
      findFirst: vi.fn(async () => event),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => (where.id === event.id ? { ...event, inquiry } : null)),
      findMany: vi.fn(async ({ where }: { where: { inquiryId: { in: string[] } } }) => (where.inquiryId.in.includes(event.inquiryId as string) ? [event] : [])),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(event, data)),
    },
  };
  const prisma = { ...tx, $transaction: vi.fn(async (work: (transaction: typeof tx) => Promise<unknown>) => work(tx)) };
  const auditWriter = { write: vi.fn(async () => undefined) };
  const notifications = { write: vi.fn(async () => undefined) };
  const inquiriesService = {
    requireConformeReady: vi.fn(async () => ({ eventId: 'evt_1', briefing: { venue: 'Shangri-La BGC', confirmedDate: null } as Record<string, unknown> | null })),
    activateAfterConforme: vi.fn(async (_tx: unknown, _inquiryId: string, signedAt: Date) => {
      inquiry.conformeSignedAt = signedAt;
      return { event, inquiry };
    }),
  };
  const commercial = {
    approvedPackage: vi.fn(async () => ({
      versionNumber: 2, title: 'Event management', option: 'B' as 'A' | 'B' | null,
      package: { total: 130_000, categories: [
        { category: 'Onsite Event Management', subtotal: 130_000, items: [{ description: 'Crew', quantity: 10 }] },
        { category: 'Game Master', subtotal: 0, items: [{ description: 'Male game master', quantity: 1 }] },
      ] },
    }) as unknown),
    payTo: vi.fn(async () => [{ label: 'BDO current account', details: '00 143 802 4101' }]),
  };
  const service = new ConformeSigningService(prisma as never, inquiriesService as never, commercial as never, auditWriter as never, notifications as never);
  return { service, inquiry, event, executions, signatures, inquiriesService, commercial, notifications };
}

describe('ConformeSigningService', () => {
  it('builds the conforme from the approved option, signs it for PMCM and replaces a version the client has not signed', async () => {
    const f = createFixture();
    const first = await f.service.prepare('inq_1', prepareInput, pmcmActor as never);
    expect(first.document).toMatchObject({
      kind: 'quotation', version: 1, proposal: { versionNumber: 2, option: 'B' },
      subtotal: 130_000, vatAmount: 15_600, total: 145_600,
      scope: [{ letter: 'A', amount: 130_000 }, { letter: 'B', amount: 0 }],
      payTo: [{ label: 'BDO current account' }],
    });
    expect(first.signatures).toEqual([expect.objectContaining({ actorRole: 'pmcm', title: 'CEO & Founder', phone: '0917 8344978', mark })]);
    expect(first.status).toBe('awaiting_client');
    expect(f.notifications.write).toHaveBeenCalledOnce();

    const second = await f.service.prepare('inq_1', { ...prepareInput, vatEnabled: false }, pmcmActor as never);
    expect(second.document).toMatchObject({ version: 2, vatAmount: 0, total: 130_000 });
    expect(f.executions.map((execution) => execution.status)).toEqual(['superseded', 'awaiting_client']);
  });

  it('refuses to prepare before the client approves the proposal, or without their option choice', async () => {
    const f = createFixture();
    f.inquiriesService.requireConformeReady.mockRejectedValueOnce(new Error('The conforme comes after the proposal'));
    await expect(f.service.prepare('inq_1', prepareInput, pmcmActor as never)).rejects.toThrow(/after the proposal/);
    f.commercial.approvedPackage.mockResolvedValueOnce(null);
    await expect(f.service.prepare('inq_1', prepareInput, pmcmActor as never)).rejects.toThrow(/Option A or B/);
    expect(f.executions).toHaveLength(0);
  });

  it('completes on the client signature: opens the workspace and fixes the signed amounts on the event; a retry changes nothing', async () => {
    const f = createFixture();
    const prepared = await f.service.prepare('inq_1', prepareInput, pmcmActor as never);
    const sign = { ...clientSignature, executionId: prepared.id, templateVersion: prepared.templateVersion, documentSha256: prepared.documentSha256 };

    await expect(f.service.signForClient({ ...sign, documentSha256: 'f'.repeat(64) }, clientActor as never, {})).rejects.toThrow(/version has changed/);
    await expect(f.service.signForClient(sign, { ...clientActor, actorEmail: 'someone@else.test' } as never, {})).rejects.toBeInstanceOf(ForbiddenException);

    const completed = await f.service.signForClient(sign, clientActor as never, { ip: '127.0.0.1' });
    expect(completed.status).toBe('completed');
    expect(completed.signatures.find((signature) => signature.actorRole === 'client')).toMatchObject({ actorName: 'JL Botor', title: 'President', companyAddress: 'C2 Building, Bonifacio Global City' });
    expect(f.event).toMatchObject({ contractSubtotal: 130_000, contractVatAmount: 15_600, contractTotal: 145_600 });
    expect(f.inquiriesService.activateAfterConforme).toHaveBeenCalledOnce();

    await expect(f.service.signForClient(sign, clientActor as never, {})).resolves.toMatchObject({ status: 'completed' });
    expect(f.signatures).toHaveLength(2);
    expect(f.inquiriesService.activateAfterConforme).toHaveBeenCalledOnce();
  });

  it("shows the client one event's conforme, waiting or signed, and refuses another client's or another session's event", async () => {
    const f = createFixture();
    await expect(f.service.forClientEvent('evt_1', clientActor as never)).resolves.toEqual({ execution: null });
    await expect(f.service.pdfForClientEvent('evt_1', clientActor as never)).rejects.toThrow(/not sent the conforme/);
    const prepared = await f.service.prepare('inq_1', prepareInput, pmcmActor as never);

    await expect(f.service.forClientEvent('evt_1', clientActor as never)).resolves.toMatchObject({ execution: { id: prepared.id, status: 'awaiting_client' } });
    // A version stored before its event was linked still names the event, so /conforme can open it.
    await expect(f.service.currentForClient(clientActor as never)).resolves.toMatchObject({ executions: [{ id: prepared.id, eventId: 'evt_1' }] });
    await f.service.signForClient({ ...clientSignature, executionId: prepared.id, templateVersion: prepared.templateVersion, documentSha256: prepared.documentSha256 }, clientActor as never, {});
    await expect(f.service.forClientEvent('evt_1', clientActor as never)).resolves.toMatchObject({ execution: { id: prepared.id, status: 'completed' } });
    await expect(f.service.pdfForClientEvent('evt_1', clientActor as never)).resolves.toMatchObject({ fileName: expect.stringMatching(/-v1.pdf$/) });

    await expect(f.service.forClientEvent('evt_1', { ...clientActor, actorEmail: 'someone@else.test' } as never)).rejects.toThrow(/Event not found/);
    await expect(f.service.forClientEvent('evt_2', clientActor as never)).rejects.toThrow(/Event not found/);
    await expect(f.service.forClientEvent('evt_1', { ...clientActor, eventId: 'evt_9' } as never)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(f.service.forClientEvent('evt_1', pmcmActor as never)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('keeps a superseded version from being signed', async () => {
    const f = createFixture();
    const first = await f.service.prepare('inq_1', prepareInput, pmcmActor as never);
    await f.service.prepare('inq_1', prepareInput, pmcmActor as never);
    await expect(f.service.signForClient({ ...clientSignature, executionId: first.id, templateVersion: 1, documentSha256: first.documentSha256 }, clientActor as never, {}))
      .rejects.toThrow(/newer version/);
  });

  it('lets only PMCM prepare and only the client sign', async () => {
    const f = createFixture();
    await expect(f.service.prepare('inq_1', prepareInput, clientActor as never)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(f.service.prepare('inq_1', prepareInput, { ...pmcmActor, actorRole: 'supplier' } as never)).rejects.toBeInstanceOf(ForbiddenException);
    const prepared = await f.service.prepare('inq_1', prepareInput, pmcmActor as never);
    await expect(f.service.signForClient({ ...clientSignature, executionId: prepared.id, templateVersion: 1, documentSha256: prepared.documentSha256 }, pmcmActor as never, {}))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prints the conforme in PMCM format with its amounts, FREE lines and the approver', async () => {
    const f = createFixture();
    await f.service.prepare('inq_1', prepareInput, pmcmActor as never);
    const { fileName, pdf } = await f.service.pdfForPmcm('inq_1', pmcmActor as never);
    const text = pdf.toString('latin1');
    expect(fileName).toMatch(/^CF-\d{4}-1-v1\.pdf$/);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    for (const expected of ['PHP 130,000.00', 'FREE', '12% VAT', 'PHP 145,600.00', 'CEO & Founder', 'CONFORME']) expect(text).toContain(expected);
    await expect(f.service.pdfForPmcm('inq_1', clientActor as never)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
