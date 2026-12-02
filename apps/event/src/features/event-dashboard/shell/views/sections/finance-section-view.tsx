"use client";

import { FinanceDeskView, type FinanceDeskPart } from "@/features/finance/desk";
import { FinanceTabs } from "./finance-tabs";
import { FinancialWorkspace } from "@/features/finance/workspace";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";

/** Finance: with an event chosen, that event's billing; otherwise the desk's To do, Clients or Suppliers tab across every event. */
export function EventDashboardFinanceSectionView({ part = "todo" }: { part?: FinanceDeskPart }) {
  const {
    selectedEvent,
    selectedInquiry,
    billingStatements,
    payments,
    notificationLogs,
    busy,
    recordPayment,
    sendBillingStatement,
    markPayment,
  } = useEventDashboardLoadedRouteViewModel();
  if (!selectedEvent) return <FinanceDeskView part={part} renderTabs={(counts) => <FinanceTabs active={part} counts={counts} />} />;
  return (
    <FinancialWorkspace
      event={selectedEvent}
      inquiry={selectedInquiry}
      billingStatements={billingStatements}
      payments={payments}
      notificationLogs={notificationLogs}
      busy={Boolean(busy)}
      onRecordPayment={recordPayment}
      onSendBilling={sendBillingStatement}
      onMarkPayment={markPayment}
    />
  );
}
