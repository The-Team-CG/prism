"use client";

import { useResource } from "@prism/portal-query";
import { eventUnreadNotices } from "../data/event-notifications-unread-resource";

export function useEventUnreadNotices() {
  const state = useResource(eventUnreadNotices, "signed-in");
  return state.status === "ready" ? state.data.unread : undefined;
}
