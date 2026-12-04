import {
  AI_EVENT_DAY_FEATURE,
  AI_SMALL_JOBS_FEATURE,
  AI_STAGE_TARGETS_FEATURE,
  STAGE_TARGET_HOURS,
  STAGE_TARGET_LABELS,
  STAGE_TARGET_STAGES,
  stageTargetResult,
  type EventCategory,
  type PrismAiScorecard,
  type PrismStageTargetCount,
  type StageTargetStage,
} from '@prism/types';

export type ScorecardSuggestionRow = {
  id: string;
  featureName: string;
  status: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  requestedAt: Date;
  declineReason: string | null;
  skippedSteps: number[];
  verifiedOutcome: string | null;
  verifiedAt: Date | null;
};

export type ScorecardInput = {
  month: string;
  category: EventCategory | null;
  suggestions: ScorecardSuggestionRow[];
  failedSteps: number;
  urgentIssues: Array<{ resolvedAt: Date | null; slaDueAt: Date | null }>;
  aiRuns: Array<{ inputTokens: number | null; outputTokens: number | null }>;
  stageTargets?: StageTargetRows;
  now?: Date;
};

export type StageTargetRow = { startedAt: Date; finishedAt: Date | null };
export type StageTargetRows = Record<StageTargetStage, StageTargetRow[]>;

export function stageTargetCounts(rows: StageTargetRows, now: Date): PrismStageTargetCount[] {
  return STAGE_TARGET_STAGES.map((stage) => {
    const results = rows[stage].map((row) => stageTargetResult(stage, row.startedAt, row.finishedAt, now));
    return {
      stage,
      label: STAGE_TARGET_LABELS[stage],
      hours: STAGE_TARGET_HOURS[stage],
      met: results.filter((result) => result === 'met').length,
      missed: results.filter((result) => result === 'missed').length,
    };
  });
}

export function firstOf(...dates: Array<Date | null | undefined>): Date | null {
  const times = dates.filter((date): date is Date => date instanceof Date).map((date) => date.getTime());
  return times.length ? new Date(Math.min(...times)) : null;
}

const PRISM = 'P.R.I.S.M';
const PENDING = 'pending_human_approval';

export function settledStatus(row: { status: string; expiresAt: Date | null }, now: Date): string {
  return row.status === PENDING && row.expiresAt !== null && row.expiresAt <= now ? 'expired' : row.status;
}

function minutesBetween(from: Date, to: Date | null) {
  return to ? Math.max(0, (to.getTime() - from.getTime()) / 60_000) : null;
}

function median(values: Array<number | null>) {
  const sorted = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return Math.round(value);
}

export function manilaMonthRange(month: string): { start: Date; end: Date } {
  const [year, monthNumber] = month.split('-').map(Number);
  return { start: new Date(Date.UTC(year, monthNumber - 1, 1, -8)), end: new Date(Date.UTC(year, monthNumber, 1, -8)) };
}

export function currentManilaMonth(now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit' }).format(now);
}

function followUpCount(rows: readonly ScorecardSuggestionRow[], featureName: string, worked: string) {
  const checked = rows.filter((row) => row.featureName === featureName && row.verifiedOutcome !== null);
  return { checked: checked.length, worked: checked.filter((row) => row.verifiedOutcome === worked).length };
}

export function buildAiScorecard(input: ScorecardInput): PrismAiScorecard {
  const asked = input.suggestions.filter((row) => row.approvedBy !== PRISM);
  const notNow = asked.filter((row) => row.status === 'rejected');
  const reasons = new Map<string, number>();
  for (const row of notNow) reasons.set(row.declineReason ?? 'no_reason', (reasons.get(row.declineReason ?? 'no_reason') ?? 0) + 1);
  const eventDay = input.suggestions.filter((row) => row.featureName === AI_EVENT_DAY_FEATURE);
  const eventDayYes = eventDay.filter((row) => row.status === 'approved');
  const settled = input.urgentIssues.filter((issue) => issue.resolvedAt);
  return {
    month: input.month,
    category: input.category,
    suggestions: {
      total: asked.length,
      saidYes: asked.filter((row) => row.status === 'approved').length,
      notNow: notNow.length,
      ranOutOfTime: asked.filter((row) => row.status === 'expired').length,
      waiting: asked.filter((row) => row.status === 'pending_human_approval').length,
      untickedSteps: asked.reduce((total, row) => total + row.skippedSteps.length, 0),
      failedSteps: input.failedSteps,
    },
    doneForYou: input.suggestions.filter((row) => row.approvedBy === PRISM).length,
    notNowReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    eventDay: {
      noticed: eventDay.length,
      saidYes: eventDayYes.length,
      medianMinutesToYes: median(eventDayYes.map((row) => minutesBetween(row.requestedAt, row.approvedAt))),
      medianMinutesToClosed: median(eventDayYes.filter((row) => row.verifiedOutcome === 'arrived').map((row) => minutesBetween(row.requestedAt, row.verifiedAt))),
      closedAfterArrival: eventDay.filter((row) => row.verifiedOutcome === 'arrived').length,
      sentToPmcm: eventDay.filter((row) => row.verifiedOutcome === 'escalated').length,
      nobodyAnswered: eventDay.filter((row) => row.verifiedOutcome === 'escalated_unanswered').length,
    },
    urgentProblems: {
      handled: settled.length,
      onTime: settled.filter((issue) => issue.slaDueAt && issue.resolvedAt && issue.resolvedAt <= issue.slaDueAt).length,
      late: settled.filter((issue) => issue.slaDueAt && issue.resolvedAt && issue.resolvedAt > issue.slaDueAt).length,
    },
    onTimeTargets: stageTargetCounts(input.stageTargets ?? { inquiry_reply: [], floor_plan_reply: [], supplier_quote: [] }, input.now ?? new Date()),
    aiUse: {
      runs: input.aiRuns.length,
      inputTokens: input.aiRuns.reduce((total, run) => total + (run.inputTokens ?? 0), 0),
      outputTokens: input.aiRuns.reduce((total, run) => total + (run.outputTokens ?? 0), 0),
    },
    followUps: {
      quoteReminders: followUpCount(input.suggestions, AI_SMALL_JOBS_FEATURE, 'quote_on_time'),
      stillReviewing: followUpCount(input.suggestions, AI_STAGE_TARGETS_FEATURE, 'replied_on_time'),
    },
  };
}
