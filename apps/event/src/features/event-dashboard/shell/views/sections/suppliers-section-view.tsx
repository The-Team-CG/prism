"use client";

import { SupplierDirectory, SupplierProfile } from "@/features/suppliers/directory";
import { useEventDashboardRouteViewModel } from "../event-dashboard-route-context";

export function EventDashboardSuppliersSectionView() {
  const viewModel = useEventDashboardRouteViewModel();
  return <SupplierDirectory session={viewModel.session} />;
}

/** One supplier's page; a new supplier starts a fresh page. */
export function EventDashboardSupplierProfileSectionView({ supplierId }: { supplierId: string }) {
  const viewModel = useEventDashboardRouteViewModel();
  return <SupplierProfile
    key={`${viewModel.session?.id ?? ""}:${supplierId}`}
    supplierId={supplierId}
    session={viewModel.session}
    onOpenEvent={(eventId) => viewModel.navigateEvent(eventId, "suppliers")}
  />;
}
