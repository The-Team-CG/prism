import type { AiAction, AiActionRunStatus, AiChangeType, AiDeclineReason, AiVerifiedOutcome } from '@prism/types';

export const AI_ACTION_RUN_STORE = Symbol('AI_ACTION_RUN_STORE');
export const AI_AUTONOMY_SETTINGS = Symbol('AI_AUTONOMY_SETTINGS');

export type AiAutonomySettings = {
  standardChanges: boolean;
  askFirst: ReadonlySet<string>;
  pausedEventIds: ReadonlySet<string>;
};

export interface AiAutonomySettingsStore {
  read(): Promise<AiAutonomySettings>;
  setStandardChanges(enabled: boolean, updatedBy: string): Promise<void>;
  setAskFirst(kind: string, askFirst: boolean, updatedBy: string): Promise<void>;
  setEventPaused(eventId: string, paused: boolean, updatedBy: string): Promise<void>;
}

export type AiSuggestionRecord = {
  id: string;
  eventId: string | null;
  featureName: string;
  status: string;
  proposedActions: AiAction[];
  changeType: AiChangeType | null;
  expiresAt: Date | null;
  facts: unknown;
};

export type AiActionRunRecord = {
  step: number;
  action: AiAction;
  status: AiActionRunStatus;
  error: string | null;
  resultRef: string | null;
  finishedAt: Date | null;
};

export type AiStepOutcome = { status: 'done'; resultRef: string | null } | { status: 'failed'; error: string };

export type NewAiSuggestion = {
  sourceKey: string;
  eventId: string | null;
  featureName: string;
  changeType: AiChangeType;
  proposedActions: AiAction[];
  expiresAt: Date;
  facts: Record<string, unknown>;
  requestedBy: string;
};

export type AiEventSuggestionRow = AiSuggestionRecord & {
  requestedAt: Date;
  decidedBy: string | null;
  decidedAt: Date | null;
  verifyAt: Date | null;
  verifiedOutcome: string | null;
  verifiedAt: Date | null;
  runs: AiActionRunRecord[];
};

export interface AiActionRunStore {
  findSuggestion(id: string): Promise<AiSuggestionRecord | null>;
  createSuggestion(input: NewAiSuggestion): Promise<string | null>;
  findSuggestionBySource(sourceKey: string): Promise<AiSuggestionRecord | null>;
  findExistingSourceKeys(sourceKeys: readonly string[]): Promise<Set<string>>;
  recordDecision(id: string, decision: 'approved' | 'rejected', decidedBy: string): Promise<boolean>;
  startRuns(suggestion: AiSuggestionRecord, skippedSteps: readonly number[], actor: string): Promise<AiActionRunRecord[]>;
  claimStep(suggestionId: string, step: number): Promise<boolean>;
  finishStep(suggestionId: string, step: number, outcome: AiStepOutcome): Promise<void>;
  listRuns(suggestionId: string): Promise<AiActionRunRecord[]>;
  recordDecline(suggestionId: string, reason: AiDeclineReason | undefined, note: string | undefined): Promise<void>;
  scheduleCheckBack(suggestionId: string, at: Date): Promise<void>;
  dueCheckBacks(featureName: string, now: Date, limit: number): Promise<AiSuggestionRecord[]>;
  recordCheckBack(suggestionId: string, outcome: AiVerifiedOutcome, at: Date): Promise<boolean>;
  expireUnanswered(featureName: string, now: Date, limit: number): Promise<AiSuggestionRecord[]>;
  listEventSuggestions(eventId: string, featureName: string, since: Date, limit: number): Promise<AiEventSuggestionRow[]>;
  countRunsSince(kind: string, actor: string, since: Date): Promise<number>;
}
