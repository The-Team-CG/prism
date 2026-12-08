"use client";

import { useState } from "react";
import { changeReviewLabel, type AiDeclineReason, type PrismAiSuggestionDecision, type PrismAiSuggestionEvidence, type PrismAiSuggestionStep, type ScopeChangeImpactInput } from "@prism/types";
import { suggestionDecisionRepository, type SuggestionDecisionRepository } from "../data/suggestion-decision-repository";
import { failedStepOf, type FailedSuggestionStep } from "../model/suggestion-decision";
import { errorText } from "@prism/ui/error-text";

export function useSuggestionDecisionViewModel({
  suggestionId,
  steps,
  onDecided,
  evidence = null,
  repository = suggestionDecisionRepository,
}: {
  suggestionId: string;
  steps: PrismAiSuggestionStep[];
  onDecided: () => void;
  evidence?: PrismAiSuggestionEvidence | null;
  repository?: SuggestionDecisionRepository;
}) {
  const change = evidence?.kind === "change" ? evidence : null;
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [changeImpacts, setChangeImpacts] = useState<ScopeChangeImpactInput | null>(change?.impacts ?? null);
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
      setError(errorText(cause, "That didn't go through. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const toggleImpact = (area: keyof ScopeChangeImpactInput) => setChangeImpacts((previous) => (previous ? { ...previous, [area]: !previous[area] } : previous));
  const shownSteps = change && changeImpacts
    ? steps.map((step) => ({ ...step, label: changeReviewLabel(change.title, changeImpacts) }))
    : steps;

  return {
    steps: shownSteps,
    changeImpacts,
    toggleImpact,
    skipped,
    busy,
    error: failed?.message ?? error,
    decided: failed !== null,
    canApprove: steps.some((step) => !skipped.has(step.step)),
    toggleStep,
    approve: () => run(() => {
      const skippedSteps = [...skipped].sort((a, b) => a - b);
      return changeImpacts ? repository.approve(suggestionId, skippedSteps, changeImpacts) : repository.approve(suggestionId, skippedSteps);
    }),
    decline: (reason: AiDeclineReason) => run(() => repository.decline(suggestionId, reason)),
    retry: () => (failed ? run(() => repository.retryStep(suggestionId, failed.step)) : Promise.resolve()),
  };
}
