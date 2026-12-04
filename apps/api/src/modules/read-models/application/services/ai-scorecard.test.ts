import { describe, expect, it } from 'vitest';
import { buildAiScorecard, currentManilaMonth, firstOf, manilaMonthRange, settledStatus, stageTargetCounts, type ScorecardSuggestionRow } from './ai-scorecard';

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 5, 5, minutes));
const row = (overrides: Partial<ScorecardSuggestionRow>): ScorecardSuggestionRow => ({
  id: 'sug', featureName: 'PARE', status: 'approved', approvedBy: 'Maxine', approvedAt: at(5), requestedAt: at(0),
  declineReason: null, skippedSteps: [], verifiedOutcome: null, verifiedAt: null, ...overrides,
});

describe('buildAiScorecard', () => {
  it('counts what people decided, what P.R.I.S.M did on its own, and why people said not now', () => {
    const card = buildAiScorecard({
      month: '2026-12',
      category: null,
      suggestions: [
        row({ id: 'a' }),
        row({ id: 'b', skippedSteps: [1] }),
        row({ id: 'c', status: 'rejected', declineReason: 'wrong_supplier' }),
        row({ id: 'd', status: 'rejected', declineReason: 'wrong_supplier' }),
        row({ id: 'e', status: 'rejected', declineReason: null }),
        row({ id: 'f', status: 'expired', approvedBy: null, approvedAt: null }),
        row({ id: 'g', status: 'pending_human_approval', approvedBy: null, approvedAt: null }),
        row({ id: 'h', featureName: 'P.R.I.S.M small jobs', approvedBy: 'P.R.I.S.M' }),
      ],
      failedSteps: 1,
      urgentIssues: [],
      aiRuns: [],
    });

    expect(card.suggestions).toEqual({ total: 7, saidYes: 2, notNow: 3, ranOutOfTime: 1, waiting: 1, untickedSteps: 1, failedSteps: 1 });
    expect(card.doneForYou).toBe(1);
    expect(card.notNowReasons).toEqual([{ reason: 'wrong_supplier', count: 2 }, { reason: 'no_reason', count: 1 }]);
  });

  it('measures the event-day loop from noticing to a yes and to a closed problem, and counts escalations', () => {
    const eventDay = { featureName: 'P.R.I.S.M event day' };
    const card = buildAiScorecard({
      month: '2026-12',
      category: null,
      suggestions: [
        row({ ...eventDay, id: 'a', approvedAt: at(3), verifiedOutcome: 'arrived', verifiedAt: at(28) }),
        row({ ...eventDay, id: 'b', approvedAt: at(5), verifiedOutcome: 'arrived', verifiedAt: at(20) }),
        row({ ...eventDay, id: 'c', approvedAt: at(9), verifiedOutcome: 'escalated', verifiedAt: at(24) }),
        row({ ...eventDay, id: 'd', status: 'expired', approvedBy: null, approvedAt: null, verifiedOutcome: 'escalated_unanswered', verifiedAt: at(15) }),
      ],
      failedSteps: 0,
      urgentIssues: [
        { resolvedAt: at(20), slaDueAt: at(30) },
        { resolvedAt: at(40), slaDueAt: at(30) },
        { resolvedAt: null, slaDueAt: at(30) },
      ],
      aiRuns: [{ inputTokens: 1200, outputTokens: 300 }, { inputTokens: null, outputTokens: null }],
    });

    expect(card.eventDay).toEqual({ noticed: 4, saidYes: 3, medianMinutesToYes: 5, medianMinutesToClosed: 24, closedAfterArrival: 2, sentToPmcm: 1, nobodyAnswered: 1 });
    expect(card.urgentProblems).toEqual({ handled: 2, onTime: 1, late: 1 });
    expect(card.aiUse).toEqual({ runs: 2, inputTokens: 1200, outputTokens: 300 });
  });

  it('counts how the follow-ups ended, leaving out those not checked yet', () => {
    const reminder = { featureName: 'P.R.I.S.M small jobs', approvedBy: 'P.R.I.S.M' };
    const stillReviewing = { featureName: 'P.R.I.S.M on-time targets' };
    const card = buildAiScorecard({
      month: '2026-12',
      category: null,
      suggestions: [
        row({ id: 'r1', ...reminder, verifiedOutcome: 'quote_on_time' }),
        row({ id: 'r2', ...reminder, verifiedOutcome: 'quote_missed' }),
        row({ id: 'r3', ...reminder }),
        row({ id: 's1', ...stillReviewing, verifiedOutcome: 'replied_on_time' }),
      ],
      failedSteps: 0,
      urgentIssues: [],
      aiRuns: [],
    });

    expect(card.followUps).toEqual({ quoteReminders: { checked: 2, worked: 1 }, stillReviewing: { checked: 1, worked: 1 } });
  });

  it('counts a suggestion nobody answered before its deadline as run out of time, not waiting', () => {
    const now = new Date('2026-12-10T00:00:00.000Z');
    expect(settledStatus({ status: 'pending_human_approval', expiresAt: new Date('2026-12-09T00:00:00.000Z') }, now)).toBe('expired');
    expect(settledStatus({ status: 'pending_human_approval', expiresAt: new Date('2026-12-11T00:00:00.000Z') }, now)).toBe('pending_human_approval');
    expect(settledStatus({ status: 'approved', expiresAt: new Date('2026-12-09T00:00:00.000Z') }, now)).toBe('approved');
  });

  it('uses Manila calendar months', () => {
    expect(manilaMonthRange('2026-12')).toEqual({ start: new Date('2026-11-30T16:00:00.000Z'), end: new Date('2026-12-31T16:00:00.000Z') });
    expect(currentManilaMonth(new Date('2026-11-30T17:00:00.000Z'))).toBe('2026-12');
  });
});

describe('on-time targets', () => {
  it('counts met and missed per stage, leaving open work that is still within its target out', () => {
    const hour = (hours: number) => new Date(Date.UTC(2026, 11, 1, hours));
    const counts = stageTargetCounts({
      inquiry_reply: [
        { startedAt: hour(0), finishedAt: hour(20) },
        { startedAt: hour(0), finishedAt: hour(30) },
        { startedAt: hour(0), finishedAt: null },
        { startedAt: hour(40), finishedAt: null },
      ],
      floor_plan_reply: [{ startedAt: hour(0), finishedAt: firstOf(null, hour(47), hour(60)) }],
      supplier_quote: [],
    }, hour(50));

    expect(counts).toEqual([
      { stage: 'inquiry_reply', label: 'Inquiries answered', hours: 24, met: 1, missed: 2 },
      { stage: 'floor_plan_reply', label: 'Client layouts answered', hours: 48, met: 1, missed: 0 },
      { stage: 'supplier_quote', label: 'Supplier quotes received', hours: 48, met: 0, missed: 0 },
    ]);
  });
});
