import type { AiActionRunRecord, AiActionRunStore, AiStepOutcome, AiSuggestionRecord } from '@prism/contexts/platform-ops';

export type MemoryStore = AiActionRunStore & {
  suggestions: Map<string, AiSuggestionRecord & { verifyAt: Date | null; verifiedOutcome: string | null; decidedBy: string | null }>;
  runs: Map<string, Map<number, AiActionRunRecord>>;
  declined?: unknown;
};

export function memoryStore(initial: AiSuggestionRecord[] = []): MemoryStore {
  const suggestions: MemoryStore['suggestions'] = new Map(initial.map((item) => [item.id, { ...item, verifyAt: null, verifiedOutcome: null, decidedBy: null }]));
  const runs: MemoryStore['runs'] = new Map();
  const runsOf = (id: string) => runs.get(id) ?? runs.set(id, new Map()).get(id)!;
  let sequence = 0;
  const store: MemoryStore = {
    suggestions,
    runs,
    findSuggestion: async (id) => suggestions.get(id) ?? null,
    findSuggestionBySource: async (sourceKey) => [...suggestions.values()].find((item) => (item.facts as { sourceKey?: string } | null)?.sourceKey === sourceKey) ?? null,
    findExistingSourceKeys: async (sourceKeys) => new Set([...suggestions.values()].flatMap((item) => {
      const key = (item.facts as { sourceKey?: string } | null)?.sourceKey;
      return key && sourceKeys.includes(key) ? [key] : [];
    })),
    createSuggestion: async (input) => {
      if ([...suggestions.values()].some((item) => (item.facts as { sourceKey?: string } | null)?.sourceKey === input.sourceKey)) return null;
      const id = `sug_${(sequence += 1)}`;
      suggestions.set(id, {
        id, eventId: input.eventId, featureName: input.featureName, status: 'pending_human_approval', proposedActions: input.proposedActions,
        changeType: input.changeType, expiresAt: input.expiresAt, facts: { ...input.facts, sourceKey: input.sourceKey }, verifyAt: null, verifiedOutcome: null, decidedBy: null,
      });
      return id;
    },
    recordDecision: async (id, decision, decidedBy) => {
      const item = suggestions.get(id);
      if (!item || item.status !== 'pending_human_approval') return false;
      Object.assign(item, { status: decision, decidedBy });
      return true;
    },
    startRuns: async (record, skippedSteps) => {
      const table = runsOf(record.id);
      record.proposedActions.forEach((action, step) => {
        if (!table.has(step)) table.set(step, { step, action, status: skippedSteps.includes(step) ? 'skipped' : 'pending', error: null, resultRef: null, finishedAt: null });
      });
      return [...table.values()];
    },
    claimStep: async (id, step) => {
      const run = runsOf(id).get(step);
      if (!run || !['pending', 'failed'].includes(run.status)) return false;
      run.status = 'running';
      return true;
    },
    finishStep: async (id, step, outcome: AiStepOutcome) => {
      const run = runsOf(id).get(step)!;
      run.status = outcome.status;
      run.error = outcome.status === 'failed' ? outcome.error : null;
      run.resultRef = outcome.status === 'done' ? outcome.resultRef : run.resultRef;
      run.finishedAt = new Date();
    },
    listRuns: async (id) => [...runsOf(id).values()].sort((a, b) => a.step - b.step),
    recordDecline: async (_id, reason, note) => { store.declined = { reason, note }; },
    scheduleCheckBack: async (id, at) => { suggestions.get(id)!.verifyAt = at; },
    dueCheckBacks: async (featureName, now) => [...suggestions.values()].filter((item) => item.featureName === featureName && item.status === 'approved'
      && item.verifiedOutcome === null && item.verifyAt !== null && item.verifyAt <= now),
    recordCheckBack: async (id, outcome) => {
      const item = suggestions.get(id)!;
      if (item.verifiedOutcome) return false;
      item.verifiedOutcome = outcome;
      return true;
    },
    expireUnanswered: async (featureName, now) => {
      const due = [...suggestions.values()].filter((item) => item.featureName === featureName && item.status === 'pending_human_approval' && item.expiresAt && item.expiresAt <= now);
      due.forEach((item) => { item.status = 'expired'; });
      return due;
    },
    countRunsSince: async (kind, actor) => [...runs.values()].flatMap((table) => [...table.values()])
      .filter((run) => run.action.kind === kind && ['running', 'done'].includes(run.status) && actor === 'P.R.I.S.M').length,
    listEventSuggestions: async (eventId, featureName) => [...suggestions.values()]
      .filter((item) => item.eventId === eventId && item.featureName === featureName)
      .map((item) => ({
        ...item, requestedAt: new Date('2026-12-05T05:40:00.000Z'), decidedAt: item.decidedBy ? new Date('2026-12-05T05:43:00.000Z') : null,
        verifiedAt: item.verifiedOutcome ? new Date('2026-12-05T06:10:00.000Z') : null, runs: [...runsOf(item.id).values()],
      })),
  };
  return store;
}
