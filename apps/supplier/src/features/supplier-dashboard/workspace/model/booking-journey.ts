import { SUPPLIER_AWAITING_CONFORME, type PrismSupplierPayableMilestone } from "@prism/types";
import type { JourneyTrackStep } from "@prism/ui/event-page";
import { daysUntil, formatPortalDate, manilaCalendarKey } from "@prism/ui/format-date";
import { formatPeso } from "@prism/ui/payment-track";
import type { PrismSupplierQuoteRequest } from "./supplier-workspace-types";

const ONSITE_DONE = "done_leaving";
/** How far through the event day each onsite update is. */
const ONSITE_PROGRESS: Record<string, number> = { arrived: 1 / 3, set_up_ready: 2 / 3 };
const short = (value: string) => formatPortalDate(value).replace(/, \d{4}$/, "");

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
  const eventPassed = eventDate ? (daysUntil(manilaCalendarKey(eventDate), todayKey) ?? 0) < 0 : false;
  const owed = payables.reduce((sum, payable) => sum + payable.remainingBalance, 0);
  const scheduled = payables.reduce((sum, payable) => sum + payable.amount, 0);
  // How far the current step has got, where the booking says: getting ready, the event day's updates, money released.
  const progress: Record<string, number | undefined> = {
    ready: readiness?.total ? readiness.done / readiness.total : undefined,
    event: ONSITE_PROGRESS[request.eventDayStatus ?? ""],
    paid: scheduled > 0 ? (scheduled - owed) / scheduled : undefined,
  };
  const steps: Array<{ id: string; label: string; done: boolean; note?: string }> = [
    { id: "quote", label: "Quote", done: true, note: quotedAt ? short(quotedAt) : undefined },
    { id: "selected", label: "Selected", done: request.status === "selected", note: "By PMCM" },
    {
      id: "confirmed",
      label: "Confirmed",
      done: request.assignmentStatus === "confirmed",
      note: request.assignmentConfirmedAt ? short(request.assignmentConfirmedAt) : request.assignmentStatus === SUPPLIER_AWAITING_CONFORME ? "After the client signs" : undefined,
    },
    {
      id: "contract",
      label: "Contract",
      // Sent is the supplier's part done: PMCM's review does not hold the booking's next step.
      done: request.contractReviewStatus === "accepted" || request.contractReviewStatus === "submitted",
      note: request.contractReviewStatus === "accepted" ? "Accepted" : request.contractReviewStatus === "submitted" ? "With PMCM" : request.contractReviewStatus === "changes_requested" ? "Changes asked" : undefined,
    },
    { id: "ready", label: "Ready", done: request.readinessStatus === "confirmed", note: request.readinessConfirmedAt ? short(request.readinessConfirmedAt) : undefined },
    { id: "event", label: "Event day", done: request.eventDayStatus === ONSITE_DONE || eventPassed, note: eventDate ? short(eventDate) : undefined },
    { id: "paid", label: "Paid", done: payables.length > 0 && owed === 0, note: payables.length === 0 ? "No schedule yet" : owed > 0 ? `${formatPeso(owed)} left` : "In full" },
  ];
  const current = steps.findIndex((step) => !step.done);
  return steps.map((step, index) => ({
    id: step.id,
    label: step.label,
    note: step.note,
    state: current === -1 || index < current ? "done" : index === current ? "current" : "next",
    ...(index === current && progress[step.id] !== undefined ? { progress: progress[step.id] } : {}),
  }));
}
