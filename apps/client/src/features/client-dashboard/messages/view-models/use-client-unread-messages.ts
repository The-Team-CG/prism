"use client";

import { useResource } from "@prism/portal-query";
import type { CommunicationUnreadCountQuery } from "@prism/types";
import { clientUnreadMessages } from "../data/client-messages-unread-resource";

export function useClientUnreadMessages(query: CommunicationUnreadCountQuery = {}) {
  const state = useResource(clientUnreadMessages, query);
  return state.status === "ready" ? state.data.unread : undefined;
}
