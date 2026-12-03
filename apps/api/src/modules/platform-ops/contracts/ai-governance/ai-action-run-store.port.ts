import type { AiAction, AiActionRunStatus, AiChangeType, AiDeclineReason } from '@prism/types';

export const AI_ACTION_RUN_STORE = Symbol('AI_ACTION_RUN_STORE');

export type AiSuggestionRecord = {
  id: string;
  eventId: string | null;
  featureName: string;
  status: string;
  proposedActions: AiAction[];
  changeType: AiChangeType | null;
  expiresAt: Date | null;
};

export type AiActionRunRecord = {
  step: number;
  action: AiAction;
  status: AiActionRunStatus;
  error: string | null;
  finishedAt: Date | null;
};

export type AiStepOutcome = { status: 'done' } | { status: 'failed'; error: string };

export interface AiActionRunStore {
  findSuggestion(id: string): Promise<AiSuggestionRecord | null>;
  startRuns(suggestion: AiSuggestionRecord, skippedSteps: readonly number[], actor: string): Promise<AiActionRunRecord[]>;
  claimStep(suggestionId: string, step: number): Promise<boolean>;
  finishStep(suggestionId: string, step: number, outcome: AiStepOutcome): Promise<void>;
  listRuns(suggestionId: string): Promise<AiActionRunRecord[]>;
  recordDecline(suggestionId: string, reason: AiDeclineReason | undefined, note: string | undefined): Promise<void>;
}
