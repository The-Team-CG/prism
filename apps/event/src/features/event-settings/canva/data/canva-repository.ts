import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

export const canvaConnection = defineResource({
  name: "event-settings.canva-connection",
  staleMs: 60_000,
  fetch: (_scope: "signed-in") => eventApi.canva.status(),
});

export const canvaRepository = {
  authorize: () => eventApi.canva.authorize(),
  disconnect: () => eventApi.canva.disconnect(),
  testimonial: (eventId: string) => eventApi.canva.testimonialDesign(eventId),
};
