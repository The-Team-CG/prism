"use client";

import type { ReactNode } from "react";
import { EventDashboardShellView } from "./event-dashboard-shell-view";
import { EventDashboardRouteContentView } from "./event-dashboard-route-content-view";
import { useEventDashboardShellViewModel } from "../view-models/use-event-dashboard-shell-view-model";
import type { EventDashboardClientProps } from "../model/event-dashboard-routing";

export function EventDashboardRouteView({ children, ...props }: EventDashboardClientProps & { children: ReactNode }) {
  const viewModel = useEventDashboardShellViewModel(props);

  return (
    <EventDashboardShellView viewModel={viewModel}>
      <EventDashboardRouteContentView viewModel={viewModel}>{children}</EventDashboardRouteContentView>
    </EventDashboardShellView>
  );
}
