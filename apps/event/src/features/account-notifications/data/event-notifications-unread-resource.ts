import { defineResource } from "@prism/portal-query";
import { notificationPreferencesRepository } from "./notification-preferences-repository";

export const eventUnreadNotices = defineResource({
  name: "event.notifications-unread",
  pollMs: 30_000,
  fetch: (_account: "signed-in") => notificationPreferencesRepository.unreadCount(),
});
