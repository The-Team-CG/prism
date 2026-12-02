import type { PrismAddendum, PrismAddendumConformeExecution, PrismPostEventAddendum, SignAddendumInput } from "@prism/types";
import { resolvePrismApiBaseUrl } from "@prism/api-client";
import { defineResource } from "@prism/portal-query";
import { clientApi, clientRoutesApi } from "@/lib/prism-api";

export const clientAddendaRepository = {
  list(eventId: string): Promise<PrismAddendum[]> {
    return clientApi.events.addenda(eventId);
  },
  async postEvent(eventId: string): Promise<PrismPostEventAddendum[]> {
    return (await clientRoutesApi.postEventAddenda.list({ params: { eventId } })).addenda;
  },
  pdfUrl(eventId: string, addendum: { id: string; kind: "change" | "post_event" }) {
    const event = encodeURIComponent(eventId);
    const id = encodeURIComponent(addendum.id);
    return addendum.kind === "post_event"
      ? `${resolvePrismApiBaseUrl()}/events/${event}/post-event-addenda/${id}/pdf`
      : `${resolvePrismApiBaseUrl()}/events/${event}/addenda/${id}/conforme-execution/pdf`;
  },
  signChange(eventId: string, addendumId: string, body: SignAddendumInput): Promise<PrismAddendumConformeExecution> {
    return clientRoutesApi.addendumConforme.sign({ params: { eventId, addendumId }, body });
  },
  signPostEvent(eventId: string, addendumId: string, body: SignAddendumInput): Promise<PrismPostEventAddendum> {
    return clientRoutesApi.postEventAddenda.sign({ params: { eventId, addendumId }, body });
  },
};

export const clientEventAddendaResource = defineResource({
  name: "client.event-addenda",
  fetch: (eventId: string) => clientAddendaRepository.list(eventId),
});

export const clientPostEventAddendaResource = defineResource({
  name: "client.event-post-event-addenda",
  fetch: (eventId: string) => clientAddendaRepository.postEvent(eventId),
});
