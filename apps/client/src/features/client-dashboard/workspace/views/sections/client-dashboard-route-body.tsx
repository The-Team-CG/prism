"use client";

import type { ReactElement } from "react";
import { ClientHomeView } from "../../../home";
import { ClientTwoStepSuggestion } from "../../../account";
import { ClientEventsView } from "../../../events";
import { ClientRequestView } from "../../../request";
import { ClientCalendarView } from "../../../calendar";
import { ClientFilesView } from "../../../files";
import { ClientMessagesView } from "../../../messages";
import { ClientPortalBillingView } from "../../../billing";
import { ClientEventWorkspaceView } from "../../../event-workspace";
import { ClientSharedFloorplansView } from "@/features/client-shared-floorplans/views/client-shared-floorplans-view";
import { ClientPrivacyRequestsView } from "../../../privacy";
import { ClientAccountView } from "../../../account";
import { ClientNotificationsView } from "../../../notifications";
import type { ClientDashboardRoute } from "../../model/client-dashboard-types";

const PORTAL_ROUTE_VIEWS: Partial<Record<ClientDashboardRoute, () => ReactElement>> = {
  home: () => <div className="space-y-5"><ClientTwoStepSuggestion /><ClientHomeView /></div>,
  "shared-floorplans": () => <ClientSharedFloorplansView />,
  request: () => <ClientRequestView />,
  events: () => <ClientEventsView />,
  calendar: () => <ClientCalendarView />,
  files: () => <ClientFilesView />,
};

const PORTAL_ONLY_VIEWS: Partial<Record<ClientDashboardRoute, () => ReactElement>> = {
  messages: () => <ClientMessagesView />,
  billing: () => <ClientPortalBillingView />,
  privacy: () => <ClientPrivacyRequestsView />,
  account: () => <ClientAccountView />,
  notifications: () => <ClientNotificationsView />,
};

export function ClientDashboardRouteBody({
  route,
  isEventScopedView,
}: {
  route: ClientDashboardRoute;
  isEventScopedView: boolean;
}) {
  if (isEventScopedView) return <ClientEventWorkspaceView />;
  const portalOnly = PORTAL_ONLY_VIEWS[route];
  if (portalOnly) return portalOnly();
  const portalView = PORTAL_ROUTE_VIEWS[route];
  return portalView ? portalView() : null;
}
