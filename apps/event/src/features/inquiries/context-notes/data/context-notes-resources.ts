import { defineResource } from "@prism/portal-query";
import { contextNotesRepository } from "./context-notes-repository";

export const eventPreConformeContext = defineResource({
  name: "inquiries.event-pre-conforme-context",
  fetch: (eventId: string) => contextNotesRepository.forEvent(eventId),
});
