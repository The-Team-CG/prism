import type { AiDeclineReason, PrismAiSuggestionDecision, ScopeChangeImpactInput } from "@prism/types";
import { coordinatorApi, pmcmApi } from "@/lib/prism-api";

export type SuggestionDecisionRepository = {
  approve(suggestionId: string, skippedSteps: number[], changeImpacts?: ScopeChangeImpactInput): Promise<PrismAiSuggestionDecision>;
  decline(suggestionId: string, reason: AiDeclineReason): Promise<PrismAiSuggestionDecision>;
  retryStep(suggestionId: string, step: number): Promise<PrismAiSuggestionDecision>;
};

type SuggestionRoutes = typeof pmcmApi.aiSuggestions | typeof coordinatorApi.aiSuggestions;

function repositoryFor(routes: SuggestionRoutes): SuggestionDecisionRepository {
  return {
    approve: (suggestionId, skippedSteps, changeImpacts) => routes.approve({ params: { suggestionId }, body: { skippedSteps, ...(changeImpacts ? { changeImpacts } : {}) } }),
    decline: (suggestionId, reason) => routes.decline({ params: { suggestionId }, body: { reason } }),
    retryStep: (suggestionId, step) => routes.retryStep({ params: { suggestionId, step: String(step) } }),
  };
}

export const suggestionDecisionRepository = repositoryFor(pmcmApi.aiSuggestions);
export const coordinatorSuggestionDecisionRepository = repositoryFor(coordinatorApi.aiSuggestions);
