"use client";

import { useResource } from "@prism/portal-query";
import { supplierEventCover } from "../data/supplier-event-cover-resource";

export function useEventCoverUrl(eventId: string, coverObjectId: string | null | undefined) {
  const state = useResource(supplierEventCover, coverObjectId ? `${eventId}:${coverObjectId}` : null);
  return state.status === "ready" ? state.data.url : undefined;
}
