"use client";

import { useResource } from "@prism/portal-query";
import type { CommunicationUnreadCountQuery } from "@prism/types";
import { eventUnreadMessages } from "../data/event-messages-unread-resource";

export function useEventUnreadMessages(query: CommunicationUnreadCountQuery = {}) {
  const state = useResource(eventUnreadMessages, query);
  return state.status === "ready" ? state.data.unread : undefined;
}
