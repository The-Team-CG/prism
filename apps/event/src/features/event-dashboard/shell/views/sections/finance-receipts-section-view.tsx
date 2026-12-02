"use client";

import { PaymentReceiptsWorkspace } from "@/features/finance/receipts";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";
import { FinanceTabs } from "./finance-tabs";

export function EventDashboardFinanceReceiptsSectionView() {
  const { events } = useEventDashboardLoadedRouteViewModel();
  return (
    <div className="space-y-5">
      <FinanceTabs active="receipts" />
      <PaymentReceiptsWorkspace events={events} />
    </div>
  );
}
