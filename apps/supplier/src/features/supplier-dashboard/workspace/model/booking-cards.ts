import { SUPPLIER_AWAITING_CONFORME, type PrismSupplierPayableMilestone, type PrismSupplierReadinessItem } from "@prism/types";
import { daysUntil, manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import { supplierNextStep } from "./supplier-next-step";
import { supplierBookingJourney } from "./booking-journey";
import type { PrismSupplierQuoteRequest } from "./supplier-workspace-types";

const YOUR_TURN = "Your next step";
/** A booking is urgent when it is the supplier's turn and the event is this close, or arrival is already late. */
const URGENT_WITHIN_DAYS = 7;

/** A step that needs no form, so the card can do it in one tap instead of opening the booking. */
export type BookingQuickAction = { kind: "confirm-assignment" } | { kind: "acknowledge-schedule"; revision: number };

export type BookingCardFacts = {
  request: PrismSupplierQuoteRequest;
  eventName: string;
  eventDate: string | null;
  eventType: string | null;
  coverObjectId: string | null;
  next: { title: string; owner: string };
  yourTurn: boolean;
  urgent: boolean;
  /** The event day has passed: the booking moves to Done. */
  done: boolean;
  steps: { done: number; total: number };
  /** When and where to arrive, and when to leave, once PMCM has set a schedule. */
  arrival: { at: string; leaveAt: string; location: string } | null;
  quickAction: BookingQuickAction | null;
  /** What PMCM agreed to pay on this booking and has released so far; null before a payment schedule exists. */
  money: { billed: number; released: number } | null;
  /** The next payout still to come, soonest first. */
  nextPayout: { amount: number; dueDate: string | null } | null;
};

function money(payables: PrismSupplierPayableMilestone[]): BookingCardFacts["money"] {
  if (payables.length === 0) return null;
  return {
    billed: payables.reduce((sum, payable) => sum + payable.amount, 0),
    released: payables.reduce((sum, payable) => sum + payable.amountReleased, 0),
  };
}

function nextPayout(payables: PrismSupplierPayableMilestone[]): BookingCardFacts["nextPayout"] {
  const open = payables.filter((payable) => payable.remainingBalance > 0)
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  return open[0] ? { amount: open[0].remainingBalance, dueDate: open[0].dueDate } : null;
}

/** The same order the next step follows: a late arrival or a contract to fix comes before a one-tap step. */
function quickAction(readiness: PrismSupplierReadinessItem | undefined): BookingQuickAction | null {
  if (!readiness || readiness.quoteStatus !== "selected" || readiness.ingressLate) return null;
  if (readiness.assignmentStatus === SUPPLIER_AWAITING_CONFORME) return null;
  if (readiness.assignmentStatus !== "confirmed") return { kind: "confirm-assignment" };
  if (readiness.contractStatus === "changes_requested" || readiness.contractStatus === "missing") return null;
  if (readiness.schedule && !readiness.schedule.acknowledged) return { kind: "acknowledge-schedule", revision: readiness.schedule.revision };
  return null;
}

function daysAway(readiness: PrismSupplierReadinessItem | undefined, todayKey: string): number | null {
  return readiness?.eventDate ? daysUntil(manilaCalendarKey(readiness.eventDate), todayKey) : null;
}

/** Everything one booking card shows, from the booking, its readiness item and its payouts. */
export function bookingCardFacts(
  request: PrismSupplierQuoteRequest,
  readiness: PrismSupplierReadinessItem | undefined,
  payables: PrismSupplierPayableMilestone[],
  todayKey = manilaDateKey(),
): BookingCardFacts {
  const next = readiness ? supplierNextStep(readiness, true) : { title: "Review booking preparation", owner: YOUR_TURN };
  const own = payables.filter((payable) => payable.requestId === request.id);
  // The same seven steps the booking's page draws as its track.
  const steps = supplierBookingJourney({ request, quotedAt: null, eventDate: readiness?.eventDate ?? null, payables: own, todayKey });
  const yourTurn = next.owner === YOUR_TURN;
  const days = daysAway(readiness, todayKey);
  return {
    request,
    eventName: readiness?.eventName || "Event details pending",
    eventDate: readiness?.eventDate ?? null,
    eventType: readiness?.eventType ?? null,
    coverObjectId: readiness?.coverObjectId ?? null,
    next: { title: next.title, owner: next.owner },
    yourTurn,
    urgent: Boolean(readiness?.ingressLate) || (yourTurn && days !== null && days <= URGENT_WITHIN_DAYS),
    done: days !== null && days < 0,
    steps: { done: steps.filter((step) => step.state === "done").length, total: steps.length },
    arrival: readiness?.schedule ? { at: readiness.schedule.ingressAt, leaveAt: readiness.schedule.egressAt, location: readiness.schedule.location } : null,
    quickAction: quickAction(readiness),
    money: money(own),
    nextPayout: nextPayout(own),
  };
}

const dateOf = (card: BookingCardFacts) => card.eventDate ?? "9999";

/** Where a booking is, as the supplier's stage strip groups it. */
export type BookingStage = "client" | "confirm" | "ready" | "event-day" | "paid" | "done";

export const BOOKING_STAGES: ReadonlyArray<{ id: BookingStage; label: string }> = [
  { id: "client", label: "Waiting on the client" },
  { id: "confirm", label: "To confirm" },
  { id: "ready", label: "Getting ready" },
  { id: "event-day", label: "Event day" },
  { id: "paid", label: "Getting paid" },
  { id: "done", label: "Done" },
];

/**
 * A booking's stage: waiting on the client's conforme, then the supplier's confirmation, then getting ready, the event
 * day itself, then waiting on payouts until everything is paid.
 */
export function bookingStage(card: BookingCardFacts, todayKey = manilaDateKey()): BookingStage {
  if (card.request.assignmentStatus === SUPPLIER_AWAITING_CONFORME) return "client";
  if (card.request.assignmentStatus !== "confirmed") return "confirm";
  const days = card.eventDate ? daysUntil(manilaCalendarKey(card.eventDate), todayKey) : null;
  if (days === 0) return "event-day";
  if (days === null || days > 0) return "ready";
  return card.money && !card.nextPayout ? "done" : "paid";
}

export type BookingGroup = { id: string; title: string; cards: BookingCardFacts[]; folded?: boolean };

/**
 * The Bookings list: what needs the supplier first (urgent, then soonest), then the rest of this week, then later
 * bookings by date, then bookings whose event has passed, most recent first and folded.
 */
export function groupBookings(cards: BookingCardFacts[], todayKey = manilaDateKey()): BookingGroup[] {
  const days = (card: BookingCardFacts) => (card.eventDate ? daysUntil(manilaCalendarKey(card.eventDate), todayKey) ?? Infinity : Infinity);
  const live = cards.filter((card) => days(card) >= 0);
  const needsYou = live.filter((card) => card.yourTurn).sort((a, b) => Number(b.urgent) - Number(a.urgent) || dateOf(a).localeCompare(dateOf(b)));
  const rest = live.filter((card) => !card.yourTurn).sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const after = cards.filter((card) => days(card) < 0).sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  return [
    { id: "needs-you", title: "Needs you", cards: needsYou },
    { id: "this-week", title: "This week", cards: rest.filter((card) => days(card) <= URGENT_WITHIN_DAYS) },
    { id: "later", title: "Later", cards: rest.filter((card) => days(card) > URGENT_WITHIN_DAYS) },
    { id: "after", title: "After the event", cards: after, folded: true },
  ].filter((group) => group.cards.length > 0);
}
