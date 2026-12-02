import { defineResource } from "@prism/portal-query";
import { notificationPreferencesRepository } from "./notification-preferences-repository";

export const clientUnreadNotices = defineResource({
  name: "client.notifications-unread",
  pollMs: 30_000,
  fetch: (_account: "signed-in") => notificationPreferencesRepository.unreadCount(),
});
