import type { PrismSupplierPayableMilestone, PrismSupplierPayoutRecord, PrismSupplierQuote, PrismSupplierQuoteRequest, PrismSupplierReadinessBoard } from "@prism/types";
import { daysUntil, formatPortalDate } from "@prism/ui/format-date";
import { formatPeso, paymentStepState, type PaymentStep } from "@prism/ui/payment-track";

/** A supplier payout due within this many days is "due soon". */
export const PAYOUT_DUE_SOON_DAYS = 7;

const dayWord = (days: number) => (days === 1 ? "1 day" : `${days} days`);

function lastRelease(payable: PrismSupplierPayableMilestone): string | null {
  return payable.history.filter((record) => record.kind === "release").map((record) => record.paymentDate).sort().pop() ?? null;
}

function when(payable: PrismSupplierPayableMilestone, state: PaymentStep["state"], todayKey: string): string {
  if (state === "paid") {
    const last = lastRelease(payable);
    return last ? `Paid ${formatPortalDate(last)}` : "Paid in full";
  }
  if (!payable.dueDate) return "No due date yet";
  const due = `Due ${formatPortalDate(payable.dueDate)}`;
  const days = daysUntil(payable.dueDate.slice(0, 10), todayKey);
  if (days === null) return due;
  if (days < 0) return `${due} · ${dayWord(-days)} late`;
  return days <= PAYOUT_DUE_SOON_DAYS ? `${due} · ${days === 0 ? "today" : `in ${dayWord(days)}`}` : due;
}

/** One payout from PMCM as the supplier reads it: how much, how much has arrived, and when the rest is due. */
export function payoutStep(payable: PrismSupplierPayableMilestone, todayKey: string): PaymentStep {
  const days = payable.dueDate ? daysUntil(payable.dueDate.slice(0, 10), todayKey) : null;
  const state = paymentStepState({ paid: payable.amountReleased, remaining: payable.remainingBalance }, days, PAYOUT_DUE_SOON_DAYS);
  const notes = payable.amountReleased > 0 && payable.remainingBalance > 0 ? [`${formatPeso(payable.remainingBalance)} still to come`] : [];
  return { id: payable.id, label: payable.label, amount: payable.amount, paid: payable.amountReleased, state, when: when(payable, state, todayKey), notes };
}

export type SupplierBooking = {
  requestId: string;
  eventName: string;
  category: string | null;
  contract: number | null;
  terms: string;
  payables: PrismSupplierPayableMilestone[];
  /** What was agreed but is not in a scheduled payout yet: the whole contract until PMCM sets a schedule. */
  unscheduled: number;
};

/**
 * Every won booking with what PMCM pays for it, named by its event. A booking whose payment schedule is not set yet
 * is listed with its agreed amount, so the supplier sees it is coming.
 */
export function supplierBookings(input: {
  payables: PrismSupplierPayableMilestone[];
  selectedQuotes: PrismSupplierQuote[];
  quoteRequests: PrismSupplierQuoteRequest[];
  readinessBoard: PrismSupplierReadinessBoard | null;
}): SupplierBooking[] {
  const requestIds = [...new Set([...input.selectedQuotes.flatMap((quote) => (quote.requestId ? [quote.requestId] : [])), ...input.payables.map((payable) => payable.requestId)])];
  return requestIds.flatMap((requestId) => {
    const request = input.quoteRequests.find((item) => item.id === requestId);
    const quote = input.selectedQuotes.find((item) => item.requestId === requestId);
    const payables = input.payables.filter((payable) => payable.requestId === requestId).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
    // A withdrawn booking keeps only what PMCM already scheduled for it; the rest of its contract is no longer owed.
    const withdrawn = request?.assignmentStatus === "withdrawn";
    if (withdrawn && payables.length === 0) return [];
    const contract = quote?.amount ?? null;
    const scheduled = payables.reduce((sum, payable) => sum + payable.amount, 0);
    return [{
      requestId,
      eventName: input.readinessBoard?.items.find((item) => item.requestId === requestId)?.eventName ?? request?.category ?? "Booking",
      category: request?.category ?? null,
      contract,
      terms: quote?.paymentTerms ?? "",
      payables,
      unscheduled: withdrawn || contract === null ? 0 : Math.max(0, contract - scheduled),
    }];
  });
}

/**
 * Bookings with agreed money PMCM has not put in a payout yet (a booking with no schedule, or the part of a contract its
 * schedule does not cover), and what that adds up to.
 */
export function unscheduledBookings(bookings: SupplierBooking[]) {
  const waiting = bookings.filter((booking) => booking.payables.length === 0 || booking.unscheduled > 0);
  return { bookings: waiting, agreed: bookings.reduce((sum, booking) => sum + booking.unscheduled, 0) };
}

/**
 * Totals across every booking: paid so far, still to come, what is late, and the next payment due. Still to come
 * includes what was agreed on bookings without a schedule yet (`unscheduled`), so it never reads ₱0 while money is owed.
 */
export function supplierPaymentTotals(payables: PrismSupplierPayableMilestone[], todayKey: string, unscheduled = 0) {
  const open = payables.filter((payable) => payable.remainingBalance > 0);
  const late = open.filter((payable) => payable.dueDate && (daysUntil(payable.dueDate.slice(0, 10), todayKey) ?? 0) < 0);
  const next = open.filter((payable) => !late.includes(payable) && payable.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0] ?? null;
  return {
    paid: payables.reduce((sum, payable) => sum + payable.amountReleased, 0),
    toCome: open.reduce((sum, payable) => sum + payable.remainingBalance, 0) + unscheduled,
    unscheduled,
    late: late.reduce((sum, payable) => sum + payable.remainingBalance, 0),
    next,
  };
}

/** With no record of a visit, payouts sent within this many days count as new. */
const NEW_WITHOUT_VISIT_DAYS = 14;

/**
 * Payouts PMCM sent since the supplier last opened Payments, for the badge and the "New" marks. With no record of a
 * visit, only the last two weeks count, so a first visit does not mark years of history new.
 */
export type PayoutReceiptState = "reversed" | "unconfirmed" | "confirmed" | "with-receipt";

/** Where one money transfer stands on the supplier's side: not yet confirmed, confirmed, confirmed with their receipt, or reversed by PMCM. */
export function payoutReceiptState(record: PrismSupplierPayoutRecord, history: PrismSupplierPayoutRecord[]): PayoutReceiptState {
  if (history.some((other) => other.reversesRecordId === record.id)) return "reversed";
  if (record.officialReceipt) return "with-receipt";
  return record.receivedAt ? "confirmed" : "unconfirmed";
}

export function newPayoutReleases(payables: PrismSupplierPayableMilestone[], seenBefore: string | null, now = new Date()): Set<string> {
  const since = seenBefore ?? new Date(now.getTime() - NEW_WITHOUT_VISIT_DAYS * 86_400_000).toISOString();
  return new Set(payables.flatMap((payable) => payable.history.filter((record) => record.kind === "release" && record.recordedAt > since).map((record) => record.id)));
}

/** The one thing a booking's payments need from the supplier: confirm a transfer arrived, send its receipt, or chase a late one. */
export type PayoutRowAction =
  | { kind: "confirm"; record: PrismSupplierPayoutRecord; payable: PrismSupplierPayableMilestone }
  | { kind: "receipt"; record: PrismSupplierPayoutRecord; payable: PrismSupplierPayableMilestone }
  | { kind: "ask" };

export type PayoutRow = {
  booking: SupplierBooking;
  paid: number;
  total: number;
  /** Everything late together, dated from the first one missed; else the next payout; null once all is paid. */
  next: { amount: number; dueDate: string | null; daysLate: number } | null;
  action: PayoutRowAction | null;
};

function receiptAction(payables: PrismSupplierPayableMilestone[]): PayoutRowAction | null {
  for (const want of ["unconfirmed", "confirmed"] as const) {
    for (const payable of payables) {
      const record = payable.history.find((item) => item.kind === "release" && payoutReceiptState(item, payable.history) === want);
      if (record) return { kind: want === "unconfirmed" ? "confirm" : "receipt", record, payable };
    }
  }
  return null;
}

/**
 * One row per booking with a payment schedule: what is paid of what was scheduled, the payout that matters next and the
 * one thing to do. Bookings with money late come first (most late first), then by next due date, then paid-up ones.
 */
export function payoutRows(bookings: SupplierBooking[], todayKey: string): PayoutRow[] {
  const rows = bookings.filter((booking) => booking.payables.length > 0).map((booking): PayoutRow => {
    const open = booking.payables.filter((payable) => payable.remainingBalance > 0);
    const daysTo = (payable: PrismSupplierPayableMilestone) => (payable.dueDate ? daysUntil(payable.dueDate.slice(0, 10), todayKey) : null);
    const late = open.filter((payable) => (daysTo(payable) ?? 0) < 0);
    const due = late.length > 0 ? late : open.slice(0, 1);
    const next = due.length > 0
      ? { amount: due.reduce((sum, payable) => sum + payable.remainingBalance, 0), dueDate: due[0].dueDate, daysLate: Math.max(0, -(daysTo(due[0]) ?? 0)) }
      : null;
    return {
      booking,
      paid: booking.payables.reduce((sum, payable) => sum + payable.amountReleased, 0),
      total: booking.payables.reduce((sum, payable) => sum + payable.amount, 0),
      next,
      action: receiptAction(booking.payables) ?? (late.length > 0 ? { kind: "ask" } : null),
    };
  });
  return rows.sort((a, b) => {
    if (!a.next || !b.next) return a.next ? -1 : b.next ? 1 : a.booking.eventName.localeCompare(b.booking.eventName);
    return b.next.daysLate - a.next.daysLate || (a.next.dueDate ?? "9999").localeCompare(b.next.dueDate ?? "9999");
  });
}
