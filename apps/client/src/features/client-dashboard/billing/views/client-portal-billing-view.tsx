"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheck, Send, WalletCards } from "lucide-react";
import { useResource } from "@prism/portal-query";
import type { PrismStatementOfAccount } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { formatPeso } from "@prism/ui/payment-track";
import { cn } from "@/app/components/ui/utils";
import { dashboardHref, useClientWorkspace } from "../../workspace/shared";
import { ClientListEmpty } from "../../shared/client-list-ui";
import { clientStatementsOfAccount, statementsKey } from "../data/statement-of-account-resource";
import { accountGroups, accountRows, accountTotals, amountToSend, type AccountRow } from "../model/client-money-rules";
import { useReportPaymentViewModel } from "../view-models/use-report-payment-view-model";
import { HowToPay } from "./how-to-pay";
import { ReportPaymentDialog } from "./report-payment-dialog";

const ROWS_SHOWN = 6;
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

/** How to pay and I've paid, for the event that needs paying first. */
function PayFirst({ statement }: { statement: PrismStatementOfAccount }) {
  const report = useReportPaymentViewModel(statement.eventId, statement.milestones);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <HowToPay eventId={statement.eventId} payTo={statement.payTo} changedSinceIssued={statement.payToChangedSinceIssued} statementNumber={statement.statementNumber} amount={amountToSend(statement, manilaDateKey())} messagesHref={dashboardHref("messages", statement.eventId)} />
      <Button size="sm" variant="ghost" className="text-ink-foreground hover:bg-ink-foreground/10 hover:text-ink-foreground" onClick={() => report.start()}><Send className="size-4" aria-hidden /> I&apos;ve paid</Button>
      <ReportPaymentDialog vm={report} milestones={statement.milestones} />
    </div>
  );
}

type AccountGroup = ReturnType<typeof accountGroups>[number];

function overdueDetail(rows: AccountRow[]): string {
  const late = rows.filter((row) => row.next && row.next.daysLate > 0);
  const balances = late.length === 1 ? "1 balance" : `${late.length} balances`;
  return `${balances} overdue · up to ${days(Math.max(...late.map((row) => row.next!.daysLate)))}`;
}

function dueSoonDetail(soon: AccountGroup): string {
  const payments = soon.payments.length === 1 ? "1 payment" : `${soon.payments.length} payments`;
  return `${payments}, the first on ${formatPortalDate(soon.payments[0].dueDate)}`;
}

/** The headline figure: what is overdue, else what is due within two weeks, else the next payment or a thank-you. */
function dueNowFigure(overdue: AccountGroup, soon: AccountGroup, rows: AccountRow[], first: AccountRow | null): [string, number, string] {
  if (overdue.total > 0) return ["Due now", overdue.total, overdueDetail(rows)];
  if (soon.total > 0) return ["Due in the next two weeks", soon.total, dueSoonDetail(soon)];
  return ["Nothing due now", 0, first?.next ? `Next: ${formatPeso(first.next.amount)} on ${formatPortalDate(first.next.dueDate)}` : "Every payment is made. Thank you."];
}

/** What needs paying now across every event, and how to pay the first of it. */
function DueNow({ statements, rows, todayKey }: { statements: PrismStatementOfAccount[]; rows: AccountRow[]; todayKey: string }) {
  const groups = accountGroups(statements, todayKey);
  const overdue = groups.find((group) => group.id === "overdue")!;
  const soon = groups.find((group) => group.id === "due-soon")!;
  const first = rows[0]?.next ? rows[0] : null;
  const firstStatement = first ? statements.find((statement) => statement.eventId === first.eventId) : undefined;
  const [label, amount, detail] = dueNowFigure(overdue, soon, rows, first);
  return (
    <section aria-labelledby="payments-due-now" className="grid content-start gap-2 rounded-2xl bg-ink p-5 text-ink-foreground">
      <h2 id="payments-due-now" className="text-sm text-ink-foreground/70">{label}</h2>
      <p className="font-heading text-4xl font-bold leading-none tabular-nums">{formatPeso(amount)}</p>
      <p className={cn("text-sm", overdue.total > 0 ? "text-[#ffb3d1]" : "text-ink-foreground/70")}>{detail}</p>
      {first && firstStatement && (overdue.total > 0 || soon.total > 0) ? (
        <div className="mt-2 grid gap-2 border-t border-ink-foreground/15 pt-3">
          <p className="text-xs text-ink-foreground/70">Start with <span className="font-semibold text-ink-foreground">{first.eventName}</span>: {formatPeso(first.next!.amount)}</p>
          <PayFirst statement={firstStatement} />
        </div>
      ) : null}
    </section>
  );
}

function PaidSoFar({ statements, rows, todayKey }: { statements: PrismStatementOfAccount[]; rows: AccountRow[]; todayKey: string }) {
  const totals = accountTotals(statements);
  const soon = accountGroups(statements, todayKey).find((group) => group.id === "due-soon")!;
  return (
    <section aria-labelledby="payments-paid" className="grid content-center gap-3 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="payments-paid" className="text-sm text-muted-foreground">Paid so far</h2>
        <p className="font-heading text-2xl font-bold tabular-nums text-foreground">{formatPeso(totals.paid)}</p>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${totals.billed > 0 ? Math.min(100, (totals.paid / totals.billed) * 100) : 0}%` }} /></div>
      <p className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
        <span>of {formatPeso(totals.billed)} across {rows.length === 1 ? "1 event" : `${rows.length} events`}</span>
        {soon.total > 0 ? <span>{formatPeso(soon.total)} due in two weeks</span> : null}
      </p>
    </section>
  );
}

function NextCell({ row }: { row: AccountRow }) {
  if (!row.next) return <span className="flex items-center gap-1.5 font-semibold text-success"><CircleCheck aria-hidden className="size-4" />Paid in full</span>;
  return row.next.daysLate > 0
    ? <span className="font-semibold text-danger">{formatPeso(row.next.amount)} · {days(row.next.daysLate)} late</span>
    : <span className="font-semibold text-foreground">{formatPeso(row.next.amount)} · {formatPortalDate(row.next.dueDate)}</span>;
}

/** One line per event: what is paid, what is next, and Pay, which opens that event's billing. */
function EventRows({ rows, eventDates }: { rows: AccountRow[]; eventDates: Map<string, string> }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, ROWS_SHOWN);
  return (
    <section aria-labelledby="payments-by-event" className="overflow-hidden rounded-2xl border border-border bg-card">
      <h2 id="payments-by-event" className="sr-only">By event</h2>
      <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_220px_190px_72px] gap-4 border-b border-border px-5 py-2.5 text-xs font-semibold text-muted-foreground max-md:hidden">
        <span>Event</span><span>Paid</span><span>Next</span><span />
      </div>
      <ul>
        {shown.map((row, index) => {
          const date = eventDates.get(row.eventId);
          return (
            <li key={row.eventId} className="grid grid-cols-[minmax(0,1fr)_220px_190px_72px] items-center gap-4 border-b border-border px-5 py-3 text-sm last:border-b-0 max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-y-2">
              <div className="min-w-0">
                <Link href={dashboardHref("billing", row.eventId)} className="block truncate font-semibold text-foreground hover:text-primary">{row.eventName}</Link>
                {date ? <p className="text-xs text-muted-foreground">{formatPortalDate(date)}</p> : null}
              </div>
              <div className="max-md:order-3 max-md:col-span-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${row.total > 0 ? Math.min(100, (row.paid / row.total) * 100) : 0}%` }} /></div>
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">{row.next ? `${formatPeso(row.paid)} of ${formatPeso(row.total)}` : formatPeso(row.total)}</p>
              </div>
              <div className="text-xs tabular-nums max-md:order-4 max-md:col-span-2"><NextCell row={row} /></div>
              <div className="flex justify-end max-md:order-2">
                {row.next ? <Button asChild size="sm" variant={index === 0 && row.next.daysLate > 0 ? "default" : "outline"} className="w-16"><Link href={dashboardHref("billing", row.eventId)}>Pay</Link></Button> : null}
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > ROWS_SHOWN ? (
        <button type="button" className="w-full border-t border-border px-5 py-3 text-left text-sm font-semibold text-primary hover:bg-muted/50" onClick={() => setAll((value) => !value)}>
          {all ? "Show fewer" : `Show ${rows.length - ROWS_SHOWN} more`}
        </button>
      ) : null}
    </section>
  );
}

/**
 * Payments across every event: what is due now with how to pay it, what is paid so far, then one line per event
 * with its next payment. Each event's own billing page has every payment, receipt and statement.
 */
export function ClientPortalBillingView() {
  const { events } = useClientWorkspace();
  const key = statementsKey(events.map((event) => event.id));
  const result = useResource(clientStatementsOfAccount, key || null);
  const statements = (result.data ?? []).filter((statement) => statement.available);
  const todayKey = manilaDateKey();

  if (events.length === 0 || (result.status !== "pending" && statements.length === 0)) {
    return <ClientListEmpty icon={WalletCards} title="No billing yet" description="Billing appears here once PMCM sends the billing statement for one of your events." />;
  }
  if (!result.data) return <p className="text-sm text-muted-foreground">Loading your billing…</p>;

  const rows = accountRows(statements, todayKey);
  const eventDates = new Map(events.map((event) => [event.id, event.eventDate]));
  return (
    <div className="@container space-y-4">
      <div className="grid gap-4 @3xl:grid-cols-[1.3fr_1fr]">
        <DueNow statements={statements} rows={rows} todayKey={todayKey} />
        <PaidSoFar statements={statements} rows={rows} todayKey={todayKey} />
      </div>
      <EventRows rows={rows} eventDates={eventDates} />
    </div>
  );
}
