import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

export const eventFinancialSummary = defineResource({
  name: "finance.event-financial-summary",
  staleMs: 15_000,
  fetch: (eventId: string, signal) => eventApi.commercial.eventFinancialSummary(eventId, { signal }),
});
