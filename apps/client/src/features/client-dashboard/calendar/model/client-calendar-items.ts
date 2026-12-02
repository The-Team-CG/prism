import { manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import { PAYMENT_CALENDAR_LOOK, paymentCalendarState, type PortalCalendarLook } from "@prism/ui/portal-calendar";
import { formatPeso } from "@prism/ui/payment-track";
import type { PrismClientWorkspace, PrismEvent } from "@prism/types";

export type ClientCalendarItemKind = "event" | "payment" | "visit" | "change_cutoff";

export interface ClientCalendarItem {
  id: string;
  date: string;
  title: string;
  detail?: string;
  status: string;
  kind: ClientCalendarItemKind;
  eventId: string;
  eventName?: string;
  chipLabel?: string;
  look?: PortalCalendarLook;
  overdue?: boolean;
  done?: boolean;
  amount?: number;
  remaining?: number;
}

export type ClientCalendarView =
  | "calendar-event-dates"
  | "calendar-meetings"
  | "calendar-deadlines"
  | "calendar-payment-due-dates";

const VIEW_FILTERS: Record<ClientCalendarView, { kind: ClientCalendarItemKind; openOnly: boolean }> = {
  "calendar-event-dates": { kind: "event", openOnly: false },
  "calendar-meetings": { kind: "visit", openOnly: false },
  "calendar-deadlines": { kind: "payment", openOnly: true },
  "calendar-payment-due-dates": { kind: "payment", openOnly: false },
};

export function clientCalendarFilter(view?: string): { kind?: ClientCalendarItemKind; openOnly: boolean } {
  return view && view in VIEW_FILTERS ? VIEW_FILTERS[view as ClientCalendarView] : { openOnly: false };
}

function isoDay(value: string) {
  return manilaCalendarKey(value);
}

type CalendarState = Pick<PrismClientWorkspace, "paymentMilestones" | "ocularVisits" | "clientEventTimelines">;
type CalendarEvent = Pick<PrismEvent, "id" | "eventName" | "eventDate" | "status"> & Partial<Pick<PrismEvent, "archived" | "freezeStatus" | "freezeDeadlineAt">>;

function eventDates(events: CalendarEvent[]): ClientCalendarItem[] {
  return events.map((event) => ({ id: `event-${event.id}`, date: isoDay(event.eventDate), title: event.eventName, status: event.status, kind: "event", eventId: event.id }));
}

function paymentDates(state: CalendarState, byId: Map<string, CalendarEvent>, today: string): ClientCalendarItem[] {
  return state.paymentMilestones.flatMap((payment) => {
    const event = byId.get(payment.eventId);
    if (!event || !payment.dueDate) return [];
    const date = isoDay(payment.dueDate);
    const state = paymentCalendarState(date, today, payment.status === "paid");
    const look = PAYMENT_CALENDAR_LOOK[state];
    return [{
      id: `payment-${payment.id}`, date, title: payment.label, chipLabel: `${payment.label} ${look.word}`, eventName: event.eventName,
      status: payment.status, kind: "payment" as const, eventId: event.id, look: { chip: look.chip, dot: look.dot, label: look.label },
      overdue: state === "late", done: state === "paid", amount: payment.amount, remaining: payment.remainingBalance,
      detail: state === "paid" ? `${formatPeso(payment.amount)} paid` : `${formatPeso(payment.remainingBalance)} to pay`,
    }];
  });
}

function siteVisits(state: CalendarState, byId: Map<string, CalendarEvent>): ClientCalendarItem[] {
  return (state.ocularVisits ?? []).flatMap((visit) => {
    const event = byId.get(visit.eventId);
    if (!event || !visit.scheduledAt) return [];
    return [{ id: `visit-${visit.eventId}`, date: isoDay(visit.scheduledAt), title: "Site visit", eventName: event.eventName, status: visit.status, kind: "visit" as const, eventId: event.id }];
  });
}

function changeCutoffs(events: CalendarEvent[]): ClientCalendarItem[] {
  return events.flatMap((event) => {
    if (event.archived || event.freezeStatus === "frozen" || !event.freezeDeadlineAt) return [];
    return [{ id: `cutoff-${event.id}`, date: isoDay(event.freezeDeadlineAt), title: "Change requests close", eventName: event.eventName, status: "open", kind: "change_cutoff" as const, eventId: event.id }];
  });
}

export function buildClientCalendarItems(state: CalendarState, events: CalendarEvent[], today = manilaDateKey()): ClientCalendarItem[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  const items = [...eventDates(events), ...paymentDates(state, byId, today), ...siteVisits(state, byId), ...changeCutoffs(events)];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
