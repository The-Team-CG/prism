"use client";

import { useSearchParams } from "next/navigation";
import { FinanceDeskView, type FinanceDeskPart } from "@/features/finance/desk";
import { FinanceTabs } from "./finance-tabs";
import { FinancialWorkspace } from "@/features/finance/workspace";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";

/** Finance: with an event chosen, that event's billing; otherwise the desk across every event, with no picker first. */
export function EventDashboardFinanceSectionView() {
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
  const part = useSearchParams().get("part");
  const deskPart: FinanceDeskPart = part === "clients" || part === "suppliers" ? part : "todo";
  if (!selectedEvent) return <FinanceDeskView part={deskPart} renderTabs={(counts) => <FinanceTabs active={deskPart} counts={counts} />} />;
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
