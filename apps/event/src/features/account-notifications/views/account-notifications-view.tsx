"use client";

import { useInvalidate } from "@prism/portal-query";
import { NotificationCenter } from "@prism/ui/notifications";
import { notificationPreferencesRepository } from "../data/notification-preferences-repository";
import { eventUnreadNotices } from "../data/event-notifications-unread-resource";
import { pmcmNoticeLink } from "../model/notice-link";
import { EndOfDayRecapPanel } from "./end-of-day-recap-panel";

/** The signed-in PMCM or coordinator account's notifications. PMCM admins also manage their end-of-day recap here. */
export function AccountNotificationsView({ role }: { role?: string }) {
  const invalidate = useInvalidate();
  return (
    <NotificationCenter
      actions={notificationPreferencesRepository}
      linkFor={(notice) => pmcmNoticeLink(notice.action, notice.eventId, role)}
      onChange={() => void invalidate(eventUnreadNotices, "signed-in")}
      settingsExtra={role === "pmcm-admin" ? <EndOfDayRecapPanel /> : undefined}
    />
  );
}
