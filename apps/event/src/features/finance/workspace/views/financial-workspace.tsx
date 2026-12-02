"use client";

import type { ReactNode } from "react";
import { useRefreshWhenChanged, useResource } from "@prism/portal-query";
import type { MarkPaymentInput, PrismBillingSource, PrismBillingStatement, PrismEvent, PrismInquiry, PrismNotificationLog, PrismPaymentMilestone } from "@prism/types";
import { manilaDateKey } from "@prism/ui/format-date";
import { financeDesk } from "@/features/finance/desk";
import { EventFinancialSummaryPanel } from "@/features/finance/financials";
import { paymentReceipts } from "@/features/finance/receipts";
import { eventStatementOfAccount } from "../data/finance-repository";
import { eventMoney } from "../model/event-money";
import { eventStatementRows, statementsHeadline } from "../model/event-statements";
import type { RecordPaymentInput } from "../model/finance-workspace-types";
import { useClientReminder } from "../view-models/use-client-reminder";
import { useFinancialWorkspaceViewModel } from "../view-models/use-financial-workspace-view-model";
import { EventFinanceQueue, EventMoneyHero, EventPaymentSchedule } from "./event-money-views";
import { BillingStatementDetails, NotificationEvidence, PaymentAtRiskAlert, RecordPaymentModal } from "./financial-workspace-sections";
import { PendingAddendaNote } from "./pending-addenda-note";
import { EventStatements } from "./event-statements";

const NO_STATEMENT = "No statement yet. One is issued when the client signs the conforme.";

/**
 * One event's billing for PMCM on one page: where the money stands (top), every statement the client gets with what it
 * bills and whether it was sent, what is still to be billed, each payment, then the work after the event and any
 * disputes, with the statement details, reconciliation and delivery log folded away.
 */
export function FinancialWorkspace({
  event,
  inquiry,
  billingStatements,
  billingSources = [],
  payments,
  notificationLogs = [],
  busy,
  onRecordPayment,
  onSendBilling,
  onMarkPayment,
  toBill,
  adjustments,
}: {
  event: PrismEvent;
  inquiry?: PrismInquiry;
  billingStatements: PrismBillingStatement[];
  billingSources?: PrismBillingSource[];
  payments: PrismPaymentMilestone[];
  notificationLogs?: PrismNotificationLog[];
  busy: boolean;
  onRecordPayment: (milestoneId: string, input: RecordPaymentInput) => Promise<void>;
  onSendBilling: (billingId: string) => Promise<void>;
  onMarkPayment: (milestoneId: string, input: MarkPaymentInput) => Promise<void>;
  /** What is still to be billed, or the way to bill something else; shown under the statements. */
  toBill?: ReactNode;
  /** Charges after the event, disputes and corrections; shown after the payments. */
  adjustments?: ReactNode;
}) {
  const statement = billingStatements.find((billing) => billing.eventId === event.id && billing.status !== "superseded");
  const rows = eventStatementRows(billingStatements, billingSources, event.id);
  const vm = useFinancialWorkspaceViewModel({ busy, onRecordPayment });
  const soa = useResource(eventStatementOfAccount, event.id).data;
  const receipts = useResource(paymentReceipts, { eventId: event.id }).data ?? [];
  const desk = useResource(financeDesk, "signed-in").data;
  const reminder = useClientReminder(event.id);
  const todayKey = manilaDateKey();
  const active = payments.filter((payment) => !payment.supersededAt);
  const paymentAtRisk = active.some((payment) => payment.status === "at_risk");
  // The statement of account is its own read, so it is read again whenever the statement or a payment changes here:
  // otherwise a statement just issued, sent or paid would not show until the page is reloaded.
  const changes = [...rows.map((row) => `${row.statement.id}:${row.statement.sentAt ?? ""}`), ...active.map((payment) => `${payment.id}:${payment.status}:${payment.amountPaid}`)].join("|");
  useRefreshWhenChanged(eventStatementOfAccount, event.id, changes);

  const statements = <EventStatements rows={rows} busy={busy} onSend={onSendBilling} empty={NO_STATEMENT}>{toBill}</EventStatements>;
  if (!soa?.available) {
    return (
      <div className="space-y-5">
        <PendingAddendaNote eventId={event.id} />
        {statements}
        {adjustments}
      </div>
    );
  }

  const money = eventMoney(soa, statement, event, todayKey);
  const nextOpen = active.find((payment) => payment.remainingBalance > 0);
  return (
    <div className="space-y-5">
      <EventMoneyHero
        money={money}
        todayKey={todayKey}
        busy={busy}
        label={statementsHeadline(rows)}
        onRecord={nextOpen ? () => vm.openRecordModal(nextOpen) : undefined}
      />
      {paymentAtRisk ? <PaymentAtRiskAlert /> : null}
      <PendingAddendaNote eventId={event.id} />
      {/* Sending is done on the statements below, so the queue does not repeat it. */}
      <EventFinanceQueue items={(desk?.queue ?? []).filter((item) => item.eventId === event.id && item.kind !== "send_statement")} />
      {statements}
      <EventPaymentSchedule
        money={money}
        payments={active}
        receipts={receipts}
        todayKey={todayKey}
        busy={busy}
        onRecord={vm.openRecordModal}
        onToggleRisk={(payment) => void onMarkPayment(payment.id, { status: payment.status === "at_risk" ? "pending" : "at_risk" })}
        reminder={{ busyId: reminder.busyId, remind: (milestoneId, label) => void reminder.remind(milestoneId, label) }}
      />
      {adjustments}
      {statement ? <BillingStatementDetails event={event} inquiry={inquiry} statement={statement} /> : null}
      <EventFinancialSummaryPanel eventId={event.id} folded />
      {notificationLogs.length > 0 ? <NotificationEvidence logs={notificationLogs} /> : null}
      {vm.activePayment ? (
        <RecordPaymentModal
          activePayment={vm.activePayment}
          amountReceived={vm.amountReceived}
          paymentDate={vm.paymentDate}
          paymentMethod={vm.paymentMethod}
          referenceNumber={vm.referenceNumber}
          busy={busy}
          onAmount={vm.setAmountReceived}
          onDate={vm.setPaymentDate}
          onMethod={vm.setPaymentMethod}
          onReference={vm.setReferenceNumber}
          onClose={() => vm.setActivePayment(null)}
          onSubmit={vm.submitRecordPayment}
        />
      ) : null}
    </div>
  );
}
