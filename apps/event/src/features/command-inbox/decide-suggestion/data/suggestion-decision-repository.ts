import type { AiDeclineReason, PrismAiSuggestionDecision } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export type SuggestionDecisionRepository = {
  approve(suggestionId: string, skippedSteps: number[]): Promise<PrismAiSuggestionDecision>;
  decline(suggestionId: string, reason: AiDeclineReason): Promise<PrismAiSuggestionDecision>;
  retryStep(suggestionId: string, step: number): Promise<PrismAiSuggestionDecision>;
};

export const suggestionDecisionRepository: SuggestionDecisionRepository = {
  approve: (suggestionId, skippedSteps) => pmcmApi.aiSuggestions.approve({ params: { suggestionId }, body: { skippedSteps } }),
  decline: (suggestionId, reason) => pmcmApi.aiSuggestions.decline({ params: { suggestionId }, body: { reason } }),
  retryStep: (suggestionId, step) => pmcmApi.aiSuggestions.retryStep({ params: { suggestionId, step: String(step) } }),
};
