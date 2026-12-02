import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

export const financeEventAddenda = defineResource({
  name: "finance.event-addenda",
  fetch: (eventId: string) => eventApi.events.addenda(eventId),
});
