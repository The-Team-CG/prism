"use client";

import { useResource } from "@prism/portal-query";
import { pmcmEventCover } from "../data/pmcm-overview-resources";

export function useEventCoverUrl(eventId: string, coverObjectId: string | null | undefined) {
  const state = useResource(pmcmEventCover, coverObjectId ? `${eventId}:${coverObjectId}` : null);
  return state.status === "ready" ? state.data.url : undefined;
}
