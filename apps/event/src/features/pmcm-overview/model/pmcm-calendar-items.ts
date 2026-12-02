import { PAYMENT_CALENDAR_LOOK, paymentCalendarState, type PortalCalendarItem, type PortalCalendarKind } from "@prism/ui/portal-calendar";
import { manilaDateKey } from "@prism/ui/format-date";
import { formatPeso } from "@prism/ui/payment-track";
import { addDays, type VisibleRange } from "@prism/ui/calendar-views";
import type { PmcmCalendarQuery, PrismPmcmCalendarItem, PrismPmcmCalendarItemKind } from "@prism/types";

export type PmcmCalendarTarget = "overview" | "suppliers" | "billing";

export type PmcmCalendarEntry = PortalCalendarItem & { eventId: string; target: PmcmCalendarTarget; scheduleDayId?: string; amount?: number };

const TARGETS: Record<PrismPmcmCalendarItemKind, PmcmCalendarTarget> = {
  event: "overview",
  ocular_visit: "overview",
  quote_deadline: "suppliers",
  payment_due: "billing",
  supplier_arrival: "suppliers",
  supplier_departure: "suppliers",
  schedule_day: "overview",
};

const CHIP_LABELS: Record<PrismPmcmCalendarItemKind, string | null> = {
  event: null,
  ocular_visit: "Ocular visit",
  quote_deadline: "Quote due",
  payment_due: "Payment due",
  supplier_arrival: "Arrival",
  supplier_departure: "Departure",
  schedule_day: null,
};

export const PMCM_CALENDAR_KINDS: Record<PrismPmcmCalendarItemKind, PortalCalendarKind> = {
  event: { label: "Event day", chip: "bg-primary/10 text-primary hover:bg-primary/15", dot: "bg-primary" },
  ocular_visit: { label: "Ocular visit", chip: "bg-info-soft text-info hover:bg-info/15", dot: "bg-info" },
  quote_deadline: { label: "Quote deadline", chip: "bg-attention-soft text-attention hover:bg-attention/15", dot: "bg-attention" },
  payment_due: { label: "Payment due", chip: "bg-attention-soft text-attention hover:bg-attention/15", dot: "bg-attention" },
  supplier_arrival: { label: "Supplier arrival", chip: "bg-secondary text-foreground hover:bg-secondary/80", dot: "bg-foreground/60" },
  supplier_departure: { label: "Supplier departure", chip: "bg-muted text-foreground hover:bg-muted/80", dot: "bg-muted-foreground" },
  schedule_day: { label: "Onsite schedule", chip: "bg-accent text-accent-foreground hover:bg-accent/80", dot: "bg-accent-foreground" },
};

function paymentLook(item: PrismPmcmCalendarItem, today: string): Pick<PmcmCalendarEntry, "look" | "chipLabel" | "overdue"> {
  if (item.kind !== "payment_due") return {};
  const state = paymentCalendarState(item.date, today, false);
  const { chip, dot, label } = PAYMENT_CALENDAR_LOOK[state];
  return { look: { chip, dot, label }, chipLabel: label, overdue: state === "late" };
}

export function toCalendarEntries(items: PrismPmcmCalendarItem[], today = manilaDateKey()): PmcmCalendarEntry[] {
  return items.map((item) => {
    const isEvent = item.kind === "event";
    return {
      id: item.id,
      date: item.date,
      kind: item.kind,
      eventId: item.eventId,
      target: TARGETS[item.kind],
      scheduleDayId: item.scheduleDayId,
      title: isEvent ? item.eventName : item.label ?? item.detail,
      chipLabel: CHIP_LABELS[item.kind] ?? (isEvent ? item.eventName : item.detail),
      eventName: isEvent ? undefined : item.eventName,
      ...(item.amount !== undefined ? { amount: item.amount, detail: `${formatPeso(item.amount)} due` } : {}),
      startTime: item.startTime,
      ...paymentLook(item, today),
    };
  });
}

const startOfMonth = (dateKey: string) => `${dateKey.slice(0, 7)}-01`;
const endOfMonth = (dateKey: string) => addDays(startOfMonth(addDays(startOfMonth(dateKey), 32)), -1);

export function calendarWindow(range: VisibleRange): PmcmCalendarQuery {
  return {
    from: startOfMonth(addDays(startOfMonth(range.from), -1)),
    to: endOfMonth(addDays(endOfMonth(range.to), 1)),
  };
}
