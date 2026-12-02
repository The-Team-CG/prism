"use client";

import { AccountNotificationsView } from "@/features/account-notifications/views/account-notifications-view";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";

export function EventDashboardNotificationsSectionView() {
  const { session } = useEventDashboardLoadedRouteViewModel();
  return <AccountNotificationsView role={session.role} />;
}
