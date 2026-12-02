import { eventApi } from "@/lib/prism-api";

export const canvaRepository = {
  status: () => eventApi.canva.status(),
  authorize: () => eventApi.canva.authorize(),
  disconnect: () => eventApi.canva.disconnect(),
  proposal: (eventId: string) => eventApi.canva.proposalDesign(eventId),
  testimonial: (eventId: string) => eventApi.canva.testimonialDesign(eventId),
};
