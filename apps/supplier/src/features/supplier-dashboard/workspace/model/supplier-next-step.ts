import { SUPPLIER_AWAITING_CONFORME, type PrismSupplierReadinessItem } from "@prism/types";
import { daysUntil, dueLabel, formatPortalDate, manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import { quoteDeadlineUrgency, readinessDeadline, supplierReadinessSection } from "./supplier-workspace-rules";
import { supplierWorkTargetHref } from "./supplier-workspace-types";

const CLOSED_QUOTE_STATUSES = ["closed", "cancelled", "expired"];
const WAITING_FOR_PMCM = "Waiting for PMCM";
const DONE = "Done";

export function groupSupplierNextSteps(items: PrismSupplierReadinessItem[], hasQuote: (item: PrismSupplierReadinessItem) => boolean) {
  const groups = new Map<string, PrismSupplierReadinessItem[]>();
  for (const item of items) {
    const title = supplierNextStep(item, hasQuote(item)).title;
    const group = groups.get(title) ?? [];
    group.push(item);
    groups.set(title, group);
  }
  return Array.from(groups, ([title, items]) => ({ title, items }));
}

export function supplierStepGroupTitle(title: string, count: number) {
  if (count === 1) return title;
  if (title === "Upload your signed contract") return `${count} contracts to upload`;
  return `${title} · ${count} bookings`;
}

export function supplierWorkHref(item: Pick<PrismSupplierReadinessItem, "quoteStatus" | "requestId">) {
  return supplierWorkTargetHref(supplierReadinessSection(item) === "bookings" ? "bookings" : "requests", item.requestId);
}

export function supplierBookingHref(requestId: string) {
  return supplierWorkTargetHref("bookings", requestId);
}

function quoteNextStep(item: PrismSupplierReadinessItem, hasQuote: boolean) {
    if (CLOSED_QUOTE_STATUSES.includes(item.quoteStatus)) return { kind: "closed" as const, title: "Request closed", detail: "Review the request and any quote you submitted.", action: "View request", owner: "For reference" };
    return hasQuote
      ? { kind: "quote-submitted" as const, title: "Quote submitted", detail: "PMCM will review your offer. Submitting a quote does not confirm a booking.", action: "Review your quote", owner: WAITING_FOR_PMCM }
      : { kind: "quote" as const, title: "Prepare your quote", detail: "Review the requested scope, price your services and send your offer to PMCM.", action: "Review request", owner: "Your next step" };
}

/** Today separates work the supplier can move now from work with PMCM; closed requests drop off. Soonest first. */
export function splitSupplierNextSteps(items: PrismSupplierReadinessItem[], hasQuote: (item: PrismSupplierReadinessItem) => boolean) {
  const live = items
    .filter((item) => !CLOSED_QUOTE_STATUSES.includes(item.quoteStatus) && supplierNextStep(item, hasQuote(item)).owner !== DONE)
    .sort((left, right) => readinessDeadline(left) - readinessDeadline(right));
  const waiting = (item: PrismSupplierReadinessItem) => supplierNextStep(item, hasQuote(item)).owner === WAITING_FOR_PMCM;
  return { yourTurn: live.filter((item) => !waiting(item)), waiting: live.filter(waiting) };
}

/** Before the booking is set: an arrival report that is late, the client's signature, or confirming the booking. */
function bookingConfirmationStep(item: PrismSupplierReadinessItem) {
  if (item.ingressLate) return { kind: "arrival" as const, title: "Arrival update needed", detail: "Your scheduled arrival time has passed without an arrival report.", action: "Update arrival status", owner: "Your next step" };
  if (item.assignmentStatus === SUPPLIER_AWAITING_CONFORME) return { kind: "awaiting-conforme" as const, title: "Selected, waiting on the client", detail: "PMCM priced the proposal with your quote. You confirm the booking once the client signs the conforme.", action: "View request", owner: WAITING_FOR_PMCM };
  if (item.assignmentStatus !== "confirmed") return { kind: "confirm" as const, title: "Confirm your booking", detail: "PMCM selected your quote. Confirm that you can take on the assignment.", action: "Review booking", owner: "Your next step" };
  return null;
}

/** Getting ready: the contract, the schedule, readiness, then PMCM's contract review. */
function bookingPreparationStep(item: PrismSupplierReadinessItem) {
  if (item.contractStatus === "changes_requested") return { kind: "contract-fix" as const, title: "Correct your contract", detail: "PMCM requested changes. Review the feedback before uploading a new version.", action: "Review contract feedback", owner: "Your next step" };
  if (item.contractStatus === "missing") return { kind: "contract" as const, title: "Upload your signed contract", detail: "PMCM needs your signed contract for review.", action: "Open booking documents", owner: "Your next step" };
  if (item.schedule && !item.schedule.acknowledged) return { kind: "schedule" as const, title: "Acknowledge your schedule", detail: "Review the latest arrival, departure and location details.", action: "Review schedule", owner: "Your next step" };
  if (item.readinessStatus !== "confirmed") return { kind: "readiness" as const, title: "Confirm your readiness", detail: "Check the booking requirements and tell PMCM when your preparation is complete.", action: "Review preparation", owner: "Your next step" };
  if (item.contractStatus === "submitted") return { kind: "contract-review" as const, title: "Contract awaiting review", detail: "PMCM is reviewing your contract. Your schedule and onsite controls remain in the booking.", action: "View booking", owner: WAITING_FOR_PMCM };
  return null;
}

/** Ready: onsite updates until the day passes; after it the booking is done, and its payments are under Payments. */
function bookingDayStep(item: PrismSupplierReadinessItem) {
  if (item.eventDate && item.eventDate < manilaDateKey()) return { kind: "complete" as const, title: "Event finished", detail: "Your work for this event is done. Its payments are under Payments.", action: "View booking", owner: DONE };
  return { kind: "updates" as const, title: "Keep PMCM updated", detail: "Review the schedule and report arrival, setup or departure as it happens.", action: "Open booking", owner: "Onsite updates" };
}

export function supplierNextStep(item: PrismSupplierReadinessItem, hasQuote: boolean) {
  if (item.quoteStatus !== "selected") return quoteNextStep(item, hasQuote);
  return bookingConfirmationStep(item) ?? bookingPreparationStep(item) ?? bookingDayStep(item);
}

function quoteDeadlineFigure(dueAt: string, due: number, now: Date): { value: string; label: string } {
  if (new Date(dueAt).getTime() < now.getTime()) {
    const late = Math.max(1, -due);
    return { value: String(late), label: late === 1 ? "day overdue" : "days overdue" };
  }
  return due <= 0 ? { value: "Today", label: "Quote due" } : { value: String(due), label: due === 1 ? "day left" : "days left" };
}

/**
 * The one number the Today lead shows: days overdue or left on a quote deadline while bidding,
 * otherwise days to the event. Counted in Philippine calendar days, as every date in the portal is.
 * Nothing when the item has no usable date.
 */
export function supplierStepFigure(
  item: Pick<PrismSupplierReadinessItem, "quoteStatus" | "dueAt" | "eventDate">,
  now = new Date(),
): { value: string; label: string } | undefined {
  const today = manilaDateKey(now);
  const daysTo = (value: string | null | undefined) => (value && Number.isFinite(new Date(value).getTime()) ? daysUntil(manilaCalendarKey(value), today) : null);
  const due = item.quoteStatus === "selected" ? null : daysTo(item.dueAt);
  if (due !== null && item.dueAt) {
    return quoteDeadlineFigure(item.dueAt, due, now);
  }
  const toGo = daysTo(item.eventDate);
  if (toGo === null || toGo < 0) return undefined;
  return toGo === 0 ? { value: "Today", label: "Event day" } : { value: String(toGo), label: toGo === 1 ? "day to event" : "days to event" };
}

/** One line under the Today title: how much is the supplier's to do and how much sits with PMCM. */
export function supplierTodaySummary(yourTurn: number, waiting: number): string {
  const parts = [
    yourTurn === 0 ? "Nothing needs you right now" : yourTurn === 1 ? "1 thing needs you" : `${yourTurn} things need you`,
    waiting ? `${waiting} waiting on PMCM` : null,
  ].filter(Boolean);
  return `${parts.join(" · ")}.`;
}

const URGENCY_TONE = { overdue: "urgent", soon: "attention" } as const;

function quoteRowStatus(item: Pick<PrismSupplierReadinessItem, "quoteStatus" | "dueAt">, now: Date): { label: string; tone: "urgent" | "attention" | "neutral" } | null {
  if (item.quoteStatus === "selected" || !item.dueAt) return null;
  const days = daysUntil(manilaCalendarKey(item.dueAt), manilaDateKey(now));
  if (days === null) return null;
  const urgency = quoteDeadlineUrgency(item, now);
  // A deadline earlier today has passed even though its calendar day has not.
  return { label: urgency === "overdue" && days >= 0 ? "Overdue" : dueLabel(days), tone: urgency ? URGENCY_TONE[urgency] : "neutral" };
}

export type SupplierStepKind = ReturnType<typeof supplierNextStep>["kind"];

/**
 * The short phrase in a work row's status column and how loud it is: the quote deadline while bidding ("Overdue 12
 * days", "Due in 2 days"), then the arrival, then the event day.
 */
export function supplierRowStatus(
  item: Pick<PrismSupplierReadinessItem, "quoteStatus" | "dueAt" | "eventDate" | "schedule" | "ingressLate">,
  now = new Date(),
): { label: string; tone: "urgent" | "attention" | "neutral" } | null {
  const quote = quoteRowStatus(item, now);
  if (quote) return quote;
  if (item.schedule) return { label: `Arrive ${formatPortalDate(item.schedule.ingressAt)}`, tone: item.ingressLate ? "urgent" : "neutral" };
  return item.eventDate ? { label: `Event ${formatPortalDate(item.eventDate)}`, tone: "neutral" } : null;
}
