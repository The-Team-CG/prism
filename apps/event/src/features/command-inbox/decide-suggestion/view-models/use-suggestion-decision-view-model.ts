"use client";

import { useState } from "react";
import type { AiDeclineReason, PrismAiSuggestionDecision, PrismCommandInboxItem } from "@prism/types";
import { suggestionDecisionRepository, type SuggestionDecisionRepository } from "../data/suggestion-decision-repository";
import { failedStepOf, suggestionIdOf, type FailedSuggestionStep } from "../model/suggestion-decision";

export function useSuggestionDecisionViewModel({
  item,
  onDecided,
  repository = suggestionDecisionRepository,
}: {
  item: PrismCommandInboxItem;
  onDecided: () => void;
  repository?: SuggestionDecisionRepository;
}) {
  const suggestionId = suggestionIdOf(item);
  const steps = item.suggestion?.steps ?? [];
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [choosingReason, setChoosingReason] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<FailedSuggestionStep | null>(null);

  const toggleStep = (step: number) => setSkipped((previous) => {
    const next = new Set(previous);
    if (next.has(step)) next.delete(step);
    else next.add(step);
    return next;
  });

  const run = async (decide: () => Promise<PrismAiSuggestionDecision>) => {
    setBusy(true);
    setError(null);
    try {
      const problem = failedStepOf(await decide());
      setFailed(problem);
      if (!problem) onDecided();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That didn't go through. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return {
    steps,
    skipped,
    busy,
    error: failed?.message ?? error,
    decided: failed !== null,
    choosingReason,
    canApprove: steps.some((step) => !skipped.has(step.step)),
    toggleStep,
    chooseReason: () => setChoosingReason(true),
    cancelReason: () => setChoosingReason(false),
    approve: () => run(() => repository.approve(suggestionId, [...skipped].sort((a, b) => a - b))),
    decline: (reason: AiDeclineReason) => run(() => repository.decline(suggestionId, reason)),
    retry: () => (failed ? run(() => repository.retryStep(suggestionId, failed.step)) : Promise.resolve()),
  };
}
