import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { AiSuggestionRecord } from '@prism/contexts/platform-ops';
import type { AiAction } from '@prism/types';
import { AiActionSteps } from './ai-action-steps';
import { AiSuggestionService, INCIDENT_FEATURE } from './ai-suggestion.service';
import { memoryStore } from './ai-suggestions.test-support';

const askHapag: AiAction = { kind: 'request_supplier_quote', eventId: 'evt_1', categoryId: 'cat_catering', supplierId: 'sup_hapag', supplierName: 'Hapag Kitchen' };
const askLumen: AiAction = { ...askHapag, supplierId: 'sup_lumen', supplierName: 'Lumen Catering' };
const maxine: ResolvedEventOpsActor = { id: 'usr_1', role: 'pmcm-admin', name: 'Maxine', email: 'maxine@pmcm.test', explicit: true, verified: true };
const coordinator: ResolvedEventOpsActor = { ...maxine, role: 'coordinator', name: 'Joy' };

function setup(overrides: Partial<AiSuggestionRecord> = {}) {
  const suggestion: AiSuggestionRecord = {
    id: 'aip_1', eventId: 'evt_1', featureName: 'PARE', status: 'pending_human_approval',
    proposedActions: [askHapag, askLumen], changeType: 'normal', expiresAt: new Date(Date.now() + 60_000), facts: {}, ...overrides,
  };
  const store = memoryStore([suggestion]);
  const stored = store.suggestions.get(suggestion.id)!;
  const supplierCommands = {
    pareApprove: vi.fn(async () => { stored.status = 'approved'; }),
    pareReject: vi.fn(async () => { stored.status = 'rejected'; }),
  };
  const commercial = { requestSupplierQuotes: vi.fn(async (): Promise<Array<{ id: string }>> => []) };
  const liveOps = {
    requireEventDayParticipant: vi.fn(async (_eventId: string, actor: ResolvedEventOpsActor) => {
      if (actor.name !== 'Joy') throw new ForbiddenException('Coordinator is not assigned to this event');
    }),
    createUrgentIssue: vi.fn(async () => ({ id: 'urg_1' })),
    createEventDayTask: vi.fn(async () => ({ id: 'task_1' })),
    updateUrgentIssue: vi.fn(async () => ({ id: 'urg_1' })),
    escalateUrgentIssue: vi.fn(async () => ({ id: 'urg_1' })),
  };
  const access = {
    requireActorRole: vi.fn(async (actor: ResolvedEventOpsActor, roles: string[]) => {
      if (!roles.includes(actor.role)) throw new ForbiddenException('Not allowed');
    }),
  };
  const auditWriter = { write: vi.fn(async (_entry: unknown, _context?: unknown) => undefined) };
  const service = new AiSuggestionService(store, supplierCommands as never, auditWriter as never, access as never, new AiActionSteps(commercial as never, supplierCommands as never, liveOps as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never), liveOps as never);
  return { service, store, suggestion: stored, supplierCommands, commercial, liveOps, auditWriter };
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

  it('starts a change review with the areas PMCM ticked, and takes areas only for a change review', async () => {
    const review: AiAction = {
      kind: 'start_change_review', eventId: 'evt_1', requestId: 'scope_1', title: 'Start 30 minutes later',
      impacts: { billing: true, supplier: true, coordinator: true, floorplan: false }, note: 'Usually affects billing, suppliers and coordinators.',
    };
    const { service, store } = setup({ featureName: 'P.R.I.S.M change impact', proposedActions: [review] });
    const ticked = { billing: false, supplier: true, coordinator: true, floorplan: true };

    await service.approve('aip_1', { skippedSteps: [], changeImpacts: ticked }, maxine);
    expect((await store.listRuns('aip_1'))[0].action).toMatchObject({ kind: 'start_change_review', impacts: ticked });

    const other = setup();
    await expect(other.service.approve('aip_1', { skippedSteps: [], changeImpacts: ticked }, maxine)).rejects.toBeInstanceOf(BadRequestException);
    expect(other.supplierCommands.pareApprove).not.toHaveBeenCalled();
  });

  describe('event-day suggestions', () => {
    const logIssue: AiAction = { kind: 'log_urgent_issue', eventId: 'evt_1', requestId: 'qr_luma', supplierName: 'LumaPro', category: 'Lights and Sound' };
    const callSupplier: AiAction = { kind: 'ask_to_call_supplier', eventId: 'evt_1', requestId: 'qr_luma', supplierName: 'LumaPro' };
    const incident = { featureName: INCIDENT_FEATURE, changeType: 'emergency' as const, proposedActions: [logIssue, callSupplier] };

    it('lets a coordinator on the event say yes, runs both steps as them, and schedules the check-back', async () => {
      const { service, store, liveOps } = setup(incident);
      const joy = { ...coordinator, name: 'Joy' };

      const decision = await service.approve('aip_1', { skippedSteps: [] }, joy);

      expect(liveOps.createUrgentIssue).toHaveBeenCalledWith('evt_1', expect.objectContaining({ title: "LumaPro hasn't arrived", severity: 'high' }), joy);
      expect(liveOps.createEventDayTask).toHaveBeenCalledWith('evt_1', expect.objectContaining({ title: 'Call LumaPro now', priority: 'high' }), joy);
      expect(decision.runs.map((run) => run.status)).toEqual(['done', 'done']);
      expect(store.suggestions.get('aip_1')).toMatchObject({ status: 'approved', decidedBy: 'Joy', verifyAt: expect.any(Date) });
      expect((await store.listRuns('aip_1'))[0].resultRef).toBe('urg_1');
    });

    it('refuses a coordinator who is not on the event, and anyone once it is decided', async () => {
      const { service, liveOps } = setup(incident);
      await expect(service.approve('aip_1', { skippedSteps: [] }, { ...coordinator, name: 'Mark' })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.decline('aip_1', { reason: 'already_handled' }, { ...coordinator, name: 'Mark' })).rejects.toBeInstanceOf(ForbiddenException);
      expect(liveOps.createUrgentIssue).not.toHaveBeenCalled();

      await service.decline('aip_1', { reason: 'already_handled' }, { ...coordinator, name: 'Joy' });
      await expect(service.approve('aip_1', { skippedSteps: [] }, maxine)).rejects.toBeInstanceOf(ConflictException);
    });

    it('shows the live desk what was suggested, who said yes, what ran and how the check-back ended', async () => {
      const { service, store } = setup(incident);
      const joy = { ...coordinator, name: 'Joy' };
      await service.approve('aip_1', { skippedSteps: [] }, joy);
      await store.recordCheckBack('aip_1', 'arrived', new Date());

      const { items } = await service.eventSuggestions('evt_1', joy);

      expect(items).toEqual([expect.objectContaining({
        id: 'aip_1', status: 'approved', decidedBy: 'Joy', outcome: 'arrived', checkBackAt: expect.any(String),
        steps: [{ step: 0, label: "Log an urgent problem: LumaPro hasn't arrived" }, { step: 1, label: 'Add a task to call LumaPro now' }],
        runs: [expect.objectContaining({ step: 0, status: 'done' }), expect.objectContaining({ step: 1, status: 'done' })],
      })]);
      await expect(service.eventSuggestions('evt_1', { ...coordinator, name: 'Mark' })).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
