"use client";

import { PaymentReceiptsWorkspace } from "@/features/finance/receipts";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";
import { FinanceTabs } from "./finance-tabs";

/** Money received outside P.R.I.S.M. is not tied to one event, so it is a Finance tab, not part of an event. */
export function EventDashboardFinanceReceiptsSectionView() {
  const { events } = useEventDashboardLoadedRouteViewModel();
  return (
    <div className="space-y-5">
      <FinanceTabs active="receipts" />
      <PaymentReceiptsWorkspace events={events} />
    </div>
  );
}
