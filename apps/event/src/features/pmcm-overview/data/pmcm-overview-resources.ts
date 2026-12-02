import { defineResource } from "@prism/portal-query";
import type { PmcmCalendarQuery } from "@prism/types";
import { getEventCoverImage } from "@prism/api-client";
import { eventApi, storedEventAccessToken } from "@/lib/prism-api";


export const pmcmEventCover = defineResource({
  name: "pmcm.event-cover",
  staleMs: 4 * 60_000,
  fetch: (key: string) => getEventCoverImage(key.slice(0, key.indexOf(":")), { authToken: storedEventAccessToken() }),
});

export const pmcmEventAttention = defineResource({
  name: "pmcm.event-attention",
  staleMs: 15_000,
  fetch: (_actor: "signed-in") => eventApi.pmcm.eventAttention(),
});

export const pmcmFileSummaries = defineResource({
  name: "pmcm.file-summaries",
  fetch: (_actor: "signed-in") => eventApi.pmcm.fileSummaries(),
});

export const pmcmCalendar = defineResource({
  name: "pmcm.calendar",
  fetch: (window: PmcmCalendarQuery) => eventApi.pmcm.calendar(window),
});

export const pmcmOneEventAttention = defineResource({
  name: "pmcm.event-attention.one",
  staleMs: 15_000,
  fetch: (eventId: string) => eventApi.pmcm.eventAttention(eventId),
});

export const pmcmEventSummaries = defineResource({
  name: "pmcm.event-summaries",
  fetch: (_actor: "signed-in") => eventApi.pmcm.eventSummaries(),
});

export const pmcmClientActivity = defineResource({
  name: "pmcm.client-activity",
  staleMs: 60_000,
  fetch: (eventId: string) => eventApi.pmcm.clientActivity(eventId),
});

export const pmcmClientFacts = defineResource({
  name: "pmcm.client-facts",
  staleMs: 60_000,
  fetch: (_actor: "signed-in") => eventApi.pmcm.clientFacts(),
});

export const pmcmSupplierNextBookings = defineResource({
  name: "pmcm.supplier-next-bookings",
  staleMs: 60_000,
  fetch: (_actor: "signed-in") => eventApi.pmcm.supplierNextBookings(),
});
