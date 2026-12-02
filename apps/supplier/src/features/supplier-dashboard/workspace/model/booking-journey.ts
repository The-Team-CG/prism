import { SUPPLIER_AWAITING_CONFORME, type PrismSupplierPayableMilestone } from "@prism/types";
import type { JourneyTrackStep } from "@prism/ui/event-page";
import { daysUntil, formatPortalDate, manilaCalendarKey } from "@prism/ui/format-date";
import { formatPeso } from "@prism/ui/payment-track";
import type { PrismSupplierQuoteRequest } from "./supplier-workspace-types";

const ONSITE_DONE = "done_leaving";
/** How far through the event day each onsite update is. */
const ONSITE_PROGRESS: Record<string, number> = { arrived: 1 / 3, set_up_ready: 2 / 3 };
const short = (value: string) => formatPortalDate(value).replace(/, \d{4}$/, "");

const shortOrNone = (value: string | null | undefined) => (value ? short(value) : undefined);

function confirmedNote(request: PrismSupplierQuoteRequest): string | undefined {
  if (request.assignmentConfirmedAt) return short(request.assignmentConfirmedAt);
  return request.assignmentStatus === SUPPLIER_AWAITING_CONFORME ? "After the client signs" : undefined;
}

const CONTRACT_NOTE: Record<string, string> = { accepted: "Accepted", submitted: "With PMCM", changes_requested: "Changes asked" };

function paidNote(payables: PrismSupplierPayableMilestone[], owed: number): string {
  if (payables.length === 0) return "No schedule yet";
  return owed > 0 ? `${formatPeso(owed)} left` : "In full";
}

function eventPassedOn(eventDate: string | null, todayKey: string): boolean {
  if (!eventDate) return false;
  return (daysUntil(manilaCalendarKey(eventDate), todayKey) ?? 0) < 0;
}

/** How far the current step has got, where the booking says: getting ready, the event day's updates, money released. */
function stepProgress(request: PrismSupplierQuoteRequest, readiness: { done: number; total: number } | undefined, scheduled: number, owed: number): Record<string, number | undefined> {
  return {
    ready: readiness?.total ? readiness.done / readiness.total : undefined,
    event: ONSITE_PROGRESS[request.eventDayStatus ?? ""],
    paid: scheduled > 0 ? (scheduled - owed) / scheduled : undefined,
  };
}

function stepState(index: number, current: number): JourneyTrackStep["state"] {
  if (current === -1 || index < current) return "done";
  return index === current ? "current" : "next";
}

/**
 * A booking as the supplier lives it, in seven steps: the quote, PMCM choosing it, confirming the booking, the
 * contract, getting ready, the event day and being paid. Each finished step says when; the first unfinished one is
 * current; the ones after it wait.
 */
export function supplierBookingJourney(input: {
  request: PrismSupplierQuoteRequest;
  quotedAt: string | null;
  eventDate: string | null;
  payables: PrismSupplierPayableMilestone[];
  todayKey: string;
  /** The steps of getting ready that are done (schedules acknowledged, tasks submitted) out of those plus confirming. */
  readiness?: { done: number; total: number };
}): JourneyTrackStep[] {
  const { request, quotedAt, eventDate, payables, todayKey, readiness } = input;
  const owed = payables.reduce((sum, payable) => sum + payable.remainingBalance, 0);
  const scheduled = payables.reduce((sum, payable) => sum + payable.amount, 0);
  const progress = stepProgress(request, readiness, scheduled, owed);
  const contract = request.contractReviewStatus ?? "";
  const steps: Array<{ id: string; label: string; done: boolean; note?: string }> = [
    { id: "quote", label: "Quote", done: true, note: shortOrNone(quotedAt) },
    { id: "selected", label: "Selected", done: request.status === "selected", note: "By PMCM" },
    { id: "confirmed", label: "Confirmed", done: request.assignmentStatus === "confirmed", note: confirmedNote(request) },
    // Sent is the supplier's part done: PMCM's review does not hold the booking's next step.
    { id: "contract", label: "Contract", done: contract === "accepted" || contract === "submitted", note: CONTRACT_NOTE[contract] },
    { id: "ready", label: "Ready", done: request.readinessStatus === "confirmed", note: shortOrNone(request.readinessConfirmedAt) },
    { id: "event", label: "Event day", done: request.eventDayStatus === ONSITE_DONE || eventPassedOn(eventDate, todayKey), note: shortOrNone(eventDate) },
    { id: "paid", label: "Paid", done: payables.length > 0 && owed === 0, note: paidNote(payables, owed) },
  ];
  const current = steps.findIndex((step) => !step.done);
  return steps.map((step, index) => ({
    id: step.id,
    label: step.label,
    note: step.note,
    state: stepState(index, current),
    ...(index === current && progress[step.id] !== undefined ? { progress: progress[step.id] } : {}),
  }));
}
