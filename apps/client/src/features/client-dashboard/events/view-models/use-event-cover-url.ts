"use client";

import { useResource } from "@prism/portal-query";
import { clientEventCover } from "../data/client-event-cover-resource";

export function useEventCoverUrl(eventId: string, coverObjectId: string | null | undefined) {
  const state = useResource(clientEventCover, coverObjectId ? `${eventId}:${coverObjectId}` : null);
  return state.status === "ready" ? state.data.url : undefined;
}
