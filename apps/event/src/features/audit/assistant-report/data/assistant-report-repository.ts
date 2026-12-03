import { defineResource } from "@prism/portal-query";
import type { AiScorecardQuery } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export const assistantReport = defineResource({
  name: "audit.assistant-report",
  staleMs: 60_000,
  fetch: (query: AiScorecardQuery, signal: AbortSignal) => pmcmApi.aiScorecard.get({ query }, { signal }),
});
