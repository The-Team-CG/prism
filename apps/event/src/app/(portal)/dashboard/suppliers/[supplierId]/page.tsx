import { EventDashboardRouteView } from "@/features/event-dashboard/shell/views/event-dashboard-route-view";
import { EventDashboardSupplierProfileSectionView } from "@/features/event-dashboard/shell/views/sections/suppliers-section-view";

export default async function EventDashboardRoutePage({ params }: { params: Promise<{ supplierId: string }> }) {
  const { supplierId } = await params;
  return (
    <EventDashboardRouteView section="suppliers" tab="overview" view="profile">
      <EventDashboardSupplierProfileSectionView supplierId={decodeURIComponent(supplierId)} />
    </EventDashboardRouteView>
  );
}
