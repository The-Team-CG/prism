"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, FileCheck2, MessageSquareText, Upload, Wallet } from "lucide-react";
import type { PrismSupplierPayableMilestone, PrismSupplierPayoutRecord, PrismSupplierWorkflowWorkspace } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Card } from "@prism/ui/components/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { formatPeso, PaymentTimeline, type PaymentStep } from "@prism/ui/payment-track";
import { payoutReceiptState, payoutRows, payoutStep, supplierBookings, supplierPaymentTotals, unscheduledBookings, type PayoutRow, type SupplierBooking } from "../../model/supplier-payments";
import type { PrismSupplierQuote, PrismSupplierReadinessBoard, SupplierWorkspace } from "../../model/supplier-workspace-types";
import { usePayoutReceipt, type PayoutReceiptViewModel } from "../../view-models/use-payout-receipt";
import { PayoutReceiptDialog } from "./payout-receipt-dialog";

const linkButton = "inline-flex items-center gap-1 font-medium text-primary hover:text-primary/80";

/** The supplier's side of one transfer: confirm it arrived, then send the official receipt, or see both done. */
function ReceiptAction({ record, payable, receipts }: { record: PrismSupplierPayoutRecord; payable: PrismSupplierPayableMilestone; receipts: PayoutReceiptViewModel }) {
  if (record.kind !== "release") return null;
  const state = payoutReceiptState(record, payable.history);
  const open = (alreadyConfirmed: boolean) => receipts.open({ record, eventId: payable.eventId, label: payable.label, alreadyConfirmed });
  if (state === "reversed") return null;
  if (state === "unconfirmed") return <button type="button" className={linkButton} onClick={() => open(false)}><CheckCircle2 className="size-3" aria-hidden /> I received this</button>;
  const confirmed = <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 className="size-3" aria-hidden /> You confirmed it {formatPortalDate(record.receivedAt)}</span>;
  if (state === "confirmed") return <>{confirmed}<button type="button" className={linkButton} onClick={() => open(true)}><Upload className="size-3" aria-hidden /> Send official receipt</button></>;
  return <>{confirmed}<span className="inline-flex items-center gap-1"><FileCheck2 className="size-3" aria-hidden /> {record.officialReceipt?.fileName}</span></>;
}

function Releases({ step, booking, fresh, receipts }: { step: PaymentStep; booking: SupplierBooking; fresh?: ReadonlySet<string>; receipts: PayoutReceiptViewModel }) {
  const payable = booking.payables.find((item) => item.id === step.id);
  if (!payable?.history.length) return null;
  return (
    <ul className="space-y-1 text-xs text-muted-foreground">
      {payable.history.map((record) => (
        <li key={record.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{record.kind === "reversal" ? "Reversed" : "Sent"} {formatPeso(record.amount)} on {formatPortalDate(record.paymentDate)} · {record.method}{record.referenceNumber ? ` · ${record.referenceNumber}` : ""}</span>
          {fresh?.has(record.id) ? <span className="rounded-md bg-success-soft px-1.5 py-0.5 text-[11px] font-semibold text-success">New</span> : null}
          <ReceiptAction record={record} payable={payable} receipts={receipts} />
        </li>
      ))}
    </ul>
  );
}

/** Bookings PMCM has not scheduled payments for yet, folded into one line under the list. */
function UnscheduledBookings({ bookings, agreed }: { bookings: SupplierBooking[]; agreed: number }) {
  if (bookings.length === 0) return null;
  return (
    <details className="group border-t border-border">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-5 py-3 text-sm">
        <span className="font-semibold text-foreground">{bookings.length === 1 ? "1 booking" : `${bookings.length} bookings`} waiting for a payment schedule</span>
        <span className="tabular-nums text-muted-foreground">{formatPeso(agreed)} agreed</span>
        <span className="ml-auto text-xs font-semibold text-primary group-open:hidden">Show</span>
        <span className="ml-auto hidden text-xs font-semibold text-primary group-open:inline">Hide</span>
      </summary>
      <ul className="divide-y divide-border border-t border-border">
        {bookings.map((booking) => (
          <li key={booking.requestId} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-5 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{booking.eventName}</p>
              <p className="text-xs text-muted-foreground">{[booking.category, booking.terms ? `Your terms: ${booking.terms}` : null].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="text-sm font-semibold tabular-nums text-foreground">
              {booking.contract === null ? "Amount to be confirmed" : booking.payables.length === 0 ? formatPeso(booking.contract) : `${formatPeso(booking.unscheduled)} of ${formatPeso(booking.contract)} not scheduled`}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const ROWS_SHOWN = 6;

type PaymentTotals = ReturnType<typeof supplierPaymentTotals>;

/** "₱50,000 on 30 Nov · Year End Party" for the next payment with a date. */
function nextPaymentLine(rows: PayoutRow[], next: PaymentTotals["next"]): string | null {
  if (!next?.dueDate) return null;
  const booking = rows.find((row) => row.booking.payables.some((payable) => payable.id === next.id))?.booking.eventName;
  return `${formatPeso(next.remainingBalance)} on ${formatPortalDate(next.dueDate)}${booking ? ` · ${booking}` : ""}`;
}

function leadHeading(late: boolean, next: boolean): string {
  if (late) return "Late from PMCM";
  return next ? "Next from PMCM" : "Nothing due from PMCM";
}

/** Under the figure: which booking is late and by how long, or the next payment, or that everything has arrived. */
function LeadDetail({ late, totals, nextLine }: { late: PayoutRow | undefined; totals: PaymentTotals; nextLine: string | null }) {
  if (late?.next) return <p className="text-sm text-[#ffb3d1]">{late.booking.eventName}{totals.late > late.next.amount ? " and more" : ""} · {days(late.next.daysLate)} late</p>;
  return <p className="text-sm text-ink-foreground/70">{nextLine ?? "Every scheduled payout has arrived."}</p>;
}

/** Money PMCM is late on leads, with who to ask; with nothing late, the next payment. */
function LeadCard({ rows, totals }: { rows: PayoutRow[]; totals: PaymentTotals }) {
  const late = rows.find((row) => row.next && row.next.daysLate > 0);
  const nextLine = nextPaymentLine(rows, totals.next);
  return (
    <section aria-labelledby="payments-lead" className="grid content-start gap-2 rounded-2xl bg-ink p-5 text-ink-foreground">
      <h2 id="payments-lead" className="text-sm text-ink-foreground/70">{leadHeading(Boolean(late), Boolean(totals.next))}</h2>
      <p className="font-heading text-4xl font-bold leading-none tabular-nums">{formatPeso(late ? totals.late : totals.next?.remainingBalance ?? 0)}</p>
      <LeadDetail late={late} totals={totals} nextLine={nextLine} />
      {late ? (
        <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-ink-foreground/15 pt-3">
          <Button asChild variant="secondary" size="sm"><Link href="/dashboard/messages"><MessageSquareText className="size-4" aria-hidden />Ask PMCM</Link></Button>
          {nextLine ? <span className="text-xs text-ink-foreground/70">Next: {nextLine}</span> : null}
        </div>
      ) : null}
    </section>
  );
}

function PaidSoFar({ totals, count }: { totals: ReturnType<typeof supplierPaymentTotals>; count: number }) {
  const total = totals.paid + totals.toCome;
  return (
    <section aria-labelledby="payments-paid" className="grid content-center gap-3 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="payments-paid" className="text-sm text-muted-foreground">Paid to you so far</h2>
        <p className="font-heading text-2xl font-bold tabular-nums text-foreground">{formatPeso(totals.paid)}</p>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${total > 0 ? Math.min(100, (totals.paid / total) * 100) : 0}%` }} /></div>
      <p className="text-xs text-muted-foreground">of {formatPeso(total)} across {count === 1 ? "1 booking" : `${count} bookings`}{totals.unscheduled > 0 ? ` · ${formatPeso(totals.unscheduled)} not scheduled yet` : ""}</p>
    </section>
  );
}

/** The row's one button: confirm a transfer arrived, send its receipt, or ask about a late one. */
function RowAction({ row, receipts, lead }: { row: PayoutRow; receipts: PayoutReceiptViewModel; lead: boolean }) {
  const action = row.action;
  if (!action) return null;
  if (action.kind === "ask") return <Button asChild size="sm" variant="outline"><Link href="/dashboard/messages">Ask PMCM</Link></Button>;
  const open = () => receipts.open({ record: action.record, eventId: action.payable.eventId, label: action.payable.label, alreadyConfirmed: action.kind === "receipt" });
  return action.kind === "confirm"
    ? <Button type="button" size="sm" variant={lead ? "default" : "outline"} onClick={open}>Confirm {formatPeso(action.record.amount)}</Button>
    : <Button type="button" size="sm" variant="outline" onClick={open}><Upload className="size-4" aria-hidden />Send receipt</Button>;
}

/** One booking: what is paid of what was scheduled, what is next, its one button; it opens to every payout and transfer. */
function PayoutRowItem({ row, eventDate, todayKey, fresh, receipts, lead }: { row: PayoutRow; eventDate?: string | null; todayKey: string; fresh?: ReadonlySet<string>; receipts: PayoutReceiptViewModel; lead: boolean }) {
  const [open, setOpen] = useState(false);
  const steps = row.booking.payables.map((payable) => payoutStep(payable, todayKey));
  return (
    <li className="border-b border-border last:border-b-0">
      <div className="grid grid-cols-[minmax(0,1fr)_220px_190px_auto] items-center gap-4 px-5 py-3 max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-y-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex min-w-0 items-center gap-2 text-left">
          <ChevronDown aria-hidden className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-foreground">{row.booking.eventName}</span>
            <span className="block text-xs text-muted-foreground">{eventDate ? formatPortalDate(eventDate) : row.booking.category}</span>
          </span>
        </button>
        <div className="max-md:order-3 max-md:col-span-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${row.total > 0 ? Math.min(100, (row.paid / row.total) * 100) : 0}%` }} /></div>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">{row.next ? `${formatPeso(row.paid)} of ${formatPeso(row.total)}` : formatPeso(row.total)}</p>
        </div>
        <p className="text-xs font-semibold tabular-nums max-md:order-4 max-md:col-span-2">
          {!row.next ? <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 aria-hidden className="size-3.5" />Paid in full</span>
            : row.next.daysLate > 0 ? <span className="text-danger">{formatPeso(row.next.amount)} · {days(row.next.daysLate)} late</span>
              : <span className="text-foreground">{formatPeso(row.next.amount)}{row.next.dueDate ? ` · ${formatPortalDate(row.next.dueDate)}` : ""}</span>}
        </p>
        <div className="flex justify-end max-md:order-2"><RowAction row={row} receipts={receipts} lead={lead} /></div>
      </div>
      {open ? (
        <div className="px-5 pb-4 pl-11">
          {row.booking.terms ? <p className="mb-2 text-xs text-muted-foreground">Your terms: {row.booking.terms}</p> : null}
          <PaymentTimeline steps={steps} label={`Payments for ${row.booking.eventName}`} detail={(step) => <Releases step={step} booking={row.booking} fresh={fresh} receipts={receipts} />} />
        </div>
      ) : null}
    </li>
  );
}

/**
 * What PMCM pays the supplier: money PMCM is late on (or the next payment) and what has arrived so far, then one row per
 * booking with what is next and the one thing to do. Bookings without a schedule fold into one line.
 */
export function PaymentsPage({ workspace, workflowWorkspace, selectedQuotes, readinessBoard, freshPayouts }: {
  workspace: SupplierWorkspace;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  selectedQuotes: PrismSupplierQuote[];
  readinessBoard: PrismSupplierReadinessBoard | null;
  /** Payouts sent since the last visit, marked "New". */
  freshPayouts?: ReadonlySet<string>;
}) {
  const payables = workflowWorkspace?.payables ?? [];
  const receipts = usePayoutReceipt(workspace.supplier.id);
  const todayKey = manilaDateKey();
  const bookings = supplierBookings({ payables, selectedQuotes, quoteRequests: workspace.quoteRequests, readinessBoard });
  if (bookings.length === 0) {
    return (
      <Card>
        <Empty className="border-0 p-6 md:p-8">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Wallet /></EmptyMedia>
            <EmptyTitle>No payments yet</EmptyTitle>
            <EmptyDescription>Once PMCM selects your quote, the agreed amount and its payment schedule appear here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Card>
    );
  }
  const waiting = unscheduledBookings(bookings);
  const totals = supplierPaymentTotals(payables, todayKey, waiting.agreed);
  const rows = payoutRows(bookings, todayKey);
  const eventDates = new Map((readinessBoard?.items ?? []).map((item) => [item.requestId, item.eventDate]));
  return <PaymentsBody rows={rows} totals={totals} count={bookings.length} waiting={waiting} eventDates={eventDates} todayKey={todayKey} fresh={freshPayouts} receipts={receipts} />;
}

function PaymentsBody({ rows, totals, count, waiting, eventDates, todayKey, fresh, receipts }: {
  rows: PayoutRow[];
  totals: ReturnType<typeof supplierPaymentTotals>;
  count: number;
  waiting: ReturnType<typeof unscheduledBookings>;
  eventDates: Map<string, string | null | undefined>;
  todayKey: string;
  fresh?: ReadonlySet<string>;
  receipts: PayoutReceiptViewModel;
}) {
  const [all, setAll] = useState(false);
  return (
    <div className="@container grid gap-4">
      <div className="grid gap-4 @3xl:grid-cols-[1.3fr_1fr]">
        <LeadCard rows={rows} totals={totals} />
        <PaidSoFar totals={totals} count={count} />
      </div>
      <section aria-label="Payments by booking" className="overflow-hidden rounded-2xl border border-border bg-card">
        <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_220px_190px_auto] gap-4 border-b border-border px-5 py-2.5 text-xs font-semibold text-muted-foreground max-md:hidden">
          <span className="pl-6">Booking</span><span>Paid</span><span>Next</span><span />
        </div>
        <ul>{(all ? rows : rows.slice(0, ROWS_SHOWN)).map((row, index) => <PayoutRowItem key={row.booking.requestId} lead={index === 0} row={row} eventDate={eventDates.get(row.booking.requestId)} todayKey={todayKey} fresh={fresh} receipts={receipts} />)}</ul>
        {rows.length > ROWS_SHOWN ? (
          <button type="button" className="w-full border-t border-border px-5 py-3 text-left text-sm font-semibold text-primary hover:bg-muted/50" onClick={() => setAll((value) => !value)}>
            {all ? "Show fewer" : `Show ${rows.length - ROWS_SHOWN} more`}
          </button>
        ) : null}
        <UnscheduledBookings bookings={waiting.bookings} agreed={waiting.agreed} />
      </section>
      <PayoutReceiptDialog vm={receipts} />
    </div>
  );
}
