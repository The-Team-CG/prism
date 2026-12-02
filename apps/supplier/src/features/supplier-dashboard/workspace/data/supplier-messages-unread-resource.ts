import { defineResource } from "@prism/portal-query";
import { CHAT_REFRESH_INTERVAL_MS } from "@prism/ui/chat";
import type { PrismAuthenticatedSession } from "@prism/types";
import { supplierMessagesRepository } from "./supplier-messages-repository";

export const supplierUnreadMessages = defineResource({
  name: "supplier.messages-unread",
  pollMs: CHAT_REFRESH_INTERVAL_MS,
  fetch: (session: PrismAuthenticatedSession) => supplierMessagesRepository.unreadCount(session),
});
