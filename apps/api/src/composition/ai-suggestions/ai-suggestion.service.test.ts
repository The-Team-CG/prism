import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { AiActionRunRecord, AiActionRunStore, AiStepOutcome, AiSuggestionRecord } from '@prism/contexts/platform-ops';
import type { AiAction } from '@prism/types';
import { AiActionSteps } from './ai-action-steps';
import { AiSuggestionService } from './ai-suggestion.service';

const askHapag: AiAction = { kind: 'request_supplier_quote', eventId: 'evt_1', categoryId: 'cat_catering', supplierId: 'sup_hapag', supplierName: 'Hapag Kitchen' };
const askLumen: AiAction = { ...askHapag, supplierId: 'sup_lumen', supplierName: 'Lumen Catering' };
const maxine: ResolvedEventOpsActor = { id: 'usr_1', role: 'pmcm-admin', name: 'Maxine', email: 'maxine@pmcm.test', explicit: true, verified: true };
const coordinator: ResolvedEventOpsActor = { ...maxine, role: 'coordinator', name: 'Joy' };

function memoryStore(suggestion: AiSuggestionRecord) {
  const runs = new Map<number, AiActionRunRecord>();
  const store: AiActionRunStore & { declined?: unknown } = {
    findSuggestion: async (id) => (id === suggestion.id ? suggestion : null),
    startRuns: async (record, skippedSteps) => {
      record.proposedActions.forEach((action, step) => {
        if (!runs.has(step)) runs.set(step, { step, action, status: skippedSteps.includes(step) ? 'skipped' : 'pending', error: null, finishedAt: null });
      });
      return [...runs.values()];
    },
    claimStep: async (_id, step) => {
      const run = runs.get(step);
      if (!run || !['pending', 'failed'].includes(run.status)) return false;
      run.status = 'running';
      return true;
    },
    finishStep: async (_id, step, outcome: AiStepOutcome) => {
      const run = runs.get(step)!;
      run.status = outcome.status;
      run.error = outcome.status === 'failed' ? outcome.error : null;
      run.finishedAt = new Date();
    },
    listRuns: async () => [...runs.values()].sort((a, b) => a.step - b.step),
    recordDecline: async (_id, reason, note) => { store.declined = { reason, note }; },
  };
  return store;
}

function setup(overrides: Partial<AiSuggestionRecord> = {}) {
  const suggestion: AiSuggestionRecord = {
    id: 'aip_1', eventId: 'evt_1', featureName: 'PARE', status: 'pending_human_approval',
    proposedActions: [askHapag, askLumen], changeType: 'normal', expiresAt: new Date(Date.now() + 60_000), ...overrides,
  };
  const store = memoryStore(suggestion);
  const supplierCommands = {
    pareApprove: vi.fn(async () => { suggestion.status = 'approved'; }),
    pareReject: vi.fn(async () => { suggestion.status = 'rejected'; }),
  };
  const commercial = { requestSupplierQuotes: vi.fn(async () => []) };
  const access = {
    requireActorRole: vi.fn(async (actor: ResolvedEventOpsActor, roles: string[]) => {
      if (!roles.includes(actor.role)) throw new ForbiddenException('Not allowed');
    }),
  };
  const auditWriter = { write: vi.fn(async (_entry: unknown, _context?: unknown) => undefined) };
  const service = new AiSuggestionService(store, supplierCommands as never, auditWriter as never, access as never, new AiActionSteps(commercial as never));
  return { service, store, suggestion, supplierCommands, commercial, auditWriter };
}

describe('AiSuggestionService', () => {
  it('runs each step as the person who said yes, and records it in the audit log as P.R.I.S.M', async () => {
    const { service, supplierCommands, commercial, auditWriter } = setup();

    const decision = await service.approve('aip_1', { skippedSteps: [] }, maxine);

    expect(supplierCommands.pareApprove).toHaveBeenCalledWith('aip_1', 'Maxine');
    expect(commercial.requestSupplierQuotes).toHaveBeenNthCalledWith(1, 'evt_1', { categoryId: 'cat_catering', supplierIds: ['sup_hapag'] }, maxine);
    expect(commercial.requestSupplierQuotes).toHaveBeenNthCalledWith(2, 'evt_1', { categoryId: 'cat_catering', supplierIds: ['sup_lumen'] }, maxine);
    expect(decision.runs.map((run) => [run.label, run.status])).toEqual([['Ask Hapag Kitchen for a quote', 'done'], ['Ask Lumen Catering for a quote', 'done']]);
    expect(auditWriter.write.mock.calls.map(([entry]) => entry)).toContainEqual(expect.objectContaining({
      action: 'P.R.I.S.M, approved by Maxine: Ask Hapag Kitchen for a quote',
      metadata: expect.objectContaining({ approvalRecordId: 'aip_1', changeType: 'normal', approvedBy: 'Maxine' }),
    }));
  });

  it('does not run a step the person unticked', async () => {
    const { service, commercial } = setup();

    const decision = await service.approve('aip_1', { skippedSteps: [0] }, maxine);

    expect(commercial.requestSupplierQuotes).toHaveBeenCalledTimes(1);
    expect(commercial.requestSupplierQuotes).toHaveBeenCalledWith('evt_1', expect.objectContaining({ supplierIds: ['sup_lumen'] }), maxine);
    expect(decision.runs.map((run) => run.status)).toEqual(['skipped', 'done']);
  });

  it('stops at a failed step, keeps earlier steps done, and retries only from the failed step', async () => {
    const { service, commercial } = setup();
    commercial.requestSupplierQuotes
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new BadRequestException('Selected suppliers already have active quote requests for this event and category'));

    const failed = await service.approve('aip_1', { skippedSteps: [] }, maxine);
    expect(failed.runs.map((run) => [run.status, run.error])).toEqual([
      ['done', null],
      ['failed', 'Selected suppliers already have active quote requests for this event and category'],
    ]);

    const retried = await service.retryStep('aip_1', 1, maxine);
    expect(retried.runs.map((run) => run.status)).toEqual(['done', 'done']);
    expect(commercial.requestSupplierQuotes).toHaveBeenCalledTimes(3);
  });

  it('hides unexpected errors behind a plain message', async () => {
    const { service, commercial } = setup({ proposedActions: [askHapag] });
    commercial.requestSupplierQuotes.mockRejectedValueOnce(new Error('connection reset by peer at 10.0.0.4'));

    const decision = await service.approve('aip_1', { skippedSteps: [] }, maxine);

    expect(decision.runs[0]).toMatchObject({ status: 'failed', error: 'This step could not run. Try again, or do it by hand.' });
  });

  it('refuses a person whose role does not own the steps, before anything is decided', async () => {
    const { service, supplierCommands, commercial } = setup();

    await expect(service.approve('aip_1', { skippedSteps: [] }, coordinator)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.decline('aip_1', { reason: 'not_needed' }, coordinator)).rejects.toBeInstanceOf(ForbiddenException);

    expect(supplierCommands.pareApprove).not.toHaveBeenCalled();
    expect(supplierCommands.pareReject).not.toHaveBeenCalled();
    expect(commercial.requestSupplierQuotes).not.toHaveBeenCalled();
  });

  it('refuses a suggestion that was already decided, has expired, or names a step it does not have', async () => {
    await expect(setup({ status: 'approved' }).service.approve('aip_1', { skippedSteps: [] }, maxine)).rejects.toBeInstanceOf(ConflictException);
    await expect(setup({ expiresAt: new Date(Date.now() - 1) }).service.approve('aip_1', { skippedSteps: [] }, maxine)).rejects.toThrow('This suggestion has expired');
    await expect(setup().service.approve('aip_1', { skippedSteps: [4] }, maxine)).rejects.toThrow('A skipped step is not part of this suggestion');
  });

  it('declines without running anything and keeps the reason', async () => {
    const { service, store, supplierCommands, commercial } = setup();

    const decision = await service.decline('aip_1', { reason: 'wrong_supplier', note: 'Client prefers Lumen' }, maxine);

    expect(decision).toEqual({ id: 'aip_1', status: 'rejected', runs: [] });
    expect(supplierCommands.pareReject).toHaveBeenCalledWith('aip_1', 'Maxine');
    expect(store.declined).toEqual({ reason: 'wrong_supplier', note: 'Client prefers Lumen' });
    expect(commercial.requestSupplierQuotes).not.toHaveBeenCalled();
  });

  it('does not run a step twice when a second yes arrives while it is running', async () => {
    const { service, store, commercial } = setup({ proposedActions: [askHapag] });
    await store.startRuns((await store.findSuggestion('aip_1'))!, [], 'Maxine');
    await store.claimStep('aip_1', 0);

    const decision = await service.approve('aip_1', { skippedSteps: [] }, maxine);

    expect(commercial.requestSupplierQuotes).not.toHaveBeenCalled();
    expect(decision.runs[0].status).toBe('running');
  });
});
