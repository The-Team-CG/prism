import { defineResource } from "@prism/portal-query";
import { coordinatorApi, pmcmApi } from "@/lib/prism-api";

export type EventDayAudience = "pmcm" | "coordinator";

const routesFor = (audience: EventDayAudience) => (audience === "pmcm" ? pmcmApi.aiSuggestions : coordinatorApi.aiSuggestions);

export const eventDaySuggestions = defineResource({
  name: "live-ops.event-day-suggestions",
  staleMs: 15_000,
  pollMs: 30_000,
  fetch: ({ eventId, audience }: { eventId: string; audience: EventDayAudience }, signal: AbortSignal) =>
    routesFor(audience).forEvent({ params: { eventId } }, { signal }),
});
