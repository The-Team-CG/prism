"use client";

import { useResource } from "@prism/portal-query";
import { clientUnreadNotices } from "../data/client-notifications-unread-resource";

export function useClientUnreadNotices() {
  const state = useResource(clientUnreadNotices, "signed-in");
  return state.status === "ready" ? state.data.unread : undefined;
}
