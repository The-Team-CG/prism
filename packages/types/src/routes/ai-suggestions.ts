import { aiEventSuggestionsSchema, approveAiSuggestionSchema, aiSuggestionDecisionSchema, declineAiSuggestionSchema } from "../schemas/ai-actions.js";
import { defineRoute } from "./define-route.js";

export const aiSuggestionRoutes = {
  forEvent: defineRoute({
    method: "GET", path: "ai/events/:eventId/suggestions", roles: ["pmcm", "coordinator"],
    response: aiEventSuggestionsSchema,
  }),
  approve: defineRoute({
    method: "POST", path: "ai/suggestions/:suggestionId/approve", roles: ["pmcm", "coordinator"],
    body: approveAiSuggestionSchema,
    response: aiSuggestionDecisionSchema,
  }),
  decline: defineRoute({
    method: "POST", path: "ai/suggestions/:suggestionId/decline", roles: ["pmcm", "coordinator"],
    body: declineAiSuggestionSchema,
    response: aiSuggestionDecisionSchema,
  }),
  retryStep: defineRoute({
    method: "POST", path: "ai/suggestions/:suggestionId/steps/:step/retry", roles: ["pmcm", "coordinator"],
    response: aiSuggestionDecisionSchema,
  }),
};
