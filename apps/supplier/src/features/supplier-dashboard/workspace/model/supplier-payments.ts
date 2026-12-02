import type { PrismSupplierPayableMilestone, PrismSupplierPayoutRecord, PrismSupplierQuote, PrismSupplierQuoteRequest, PrismSupplierReadinessBoard } from "@prism/types";
import { daysUntil, formatPortalDate } from "@prism/ui/format-date";
import { formatPeso, paymentStepState, type PaymentStep } from "@prism/ui/payment-track";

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
  unscheduled: number;
};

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

export function unscheduledBookings(bookings: SupplierBooking[]) {
  const waiting = bookings.filter((booking) => booking.payables.length === 0 || booking.unscheduled > 0);
  return { bookings: waiting, agreed: bookings.reduce((sum, booking) => sum + booking.unscheduled, 0) };
}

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

const NEW_WITHOUT_VISIT_DAYS = 14;

export type PayoutReceiptState = "reversed" | "unconfirmed" | "confirmed" | "with-receipt";

export function payoutReceiptState(record: PrismSupplierPayoutRecord, history: PrismSupplierPayoutRecord[]): PayoutReceiptState {
  if (history.some((other) => other.reversesRecordId === record.id)) return "reversed";
  if (record.officialReceipt) return "with-receipt";
  return record.receivedAt ? "confirmed" : "unconfirmed";
}

export function newPayoutReleases(payables: PrismSupplierPayableMilestone[], seenBefore: string | null, now = new Date()): Set<string> {
  const since = seenBefore ?? new Date(now.getTime() - NEW_WITHOUT_VISIT_DAYS * 86_400_000).toISOString();
  return new Set(payables.flatMap((payable) => payable.history.filter((record) => record.kind === "release" && record.recordedAt > since).map((record) => record.id)));
}

export type PayoutRowAction =
  | { kind: "confirm"; record: PrismSupplierPayoutRecord; payable: PrismSupplierPayableMilestone }
  | { kind: "receipt"; record: PrismSupplierPayoutRecord; payable: PrismSupplierPayableMilestone }
  | { kind: "ask" };

export type PayoutRow = {
  booking: SupplierBooking;
  paid: number;
  total: number;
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
