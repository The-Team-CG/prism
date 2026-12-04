import type { AiDeclineReason, PrismAiSuggestionDecision, PrismCommandInboxItem } from "@prism/types";

export const SUGGESTION_ITEM_PREFIX = "suggestion:";

export const DECLINE_REASON_LABELS: ReadonlyArray<{ reason: AiDeclineReason; label: string }> = [
  { reason: "already_handled", label: "Already handled" },
  { reason: "wrong_supplier", label: "Wrong supplier" },
  { reason: "not_needed", label: "Not needed" },
  { reason: "other", label: "Other reason" },
];

export type FailedSuggestionStep = { step: number; message: string };

export function suggestionIdOf(item: Pick<PrismCommandInboxItem, "id">): string {
  return item.id.startsWith(SUGGESTION_ITEM_PREFIX) ? item.id.slice(SUGGESTION_ITEM_PREFIX.length) : item.id;
}

export function failedStepOf(decision: PrismAiSuggestionDecision): FailedSuggestionStep | null {
  const failed = decision.runs.find((run) => run.status === "failed");
  return failed ? { step: failed.step, message: `${failed.label} didn't go through: ${failed.error ?? "try again, or do it by hand."}` } : null;
}
