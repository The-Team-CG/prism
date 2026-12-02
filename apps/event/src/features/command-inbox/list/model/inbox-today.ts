import type { PrismLiveOps, PrismPmcmCalendarItem } from "@prism/types";
import { addDays } from "@prism/ui/calendar-views";

export const INBOX_TODAY_LOOKAHEAD_DAYS = 60;
const WEEK_LIMIT = 3;

export type InboxTodayEvent = Pick<PrismPmcmCalendarItem, "eventId" | "eventName" | "date" | "detail" | "startTime">;

export interface InboxToday {
  lead: (InboxTodayEvent & { live: boolean }) | null;
  week: InboxTodayEvent[];
}

export function selectInboxToday(items: PrismPmcmCalendarItem[], todayKey: string): InboxToday {
  const seen = new Set<string>();
  const events = items
    .filter((item) => item.kind === "event" && item.date >= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.eventName.localeCompare(b.eventName))
    .filter((item) => (seen.has(item.eventId) ? false : (seen.add(item.eventId), true)))
    .map(({ eventId, eventName, date, detail, startTime }) => ({ eventId, eventName, date, detail, startTime }));
  const [lead, ...rest] = events;
  if (!lead) return { lead: null, week: [] };
  const weekEnd = addDays(todayKey, 7);
  return { lead: { ...lead, live: lead.date === todayKey }, week: rest.filter((item) => item.date <= weekEnd).slice(0, WEEK_LIMIT) };
}

export type InboxLiveCounts = { guestsIn: number; guestsExpected: number | null; openIssues: number };

export function inboxLiveCounts(liveOps: Pick<PrismLiveOps, "guestAttendanceCount" | "urgentIssues" | "briefing">): InboxLiveCounts {
  const expected = liveOps.briefing?.guestCount;
  return {
    guestsIn: liveOps.guestAttendanceCount,
    guestsExpected: typeof expected === "number" && expected > 0 ? expected : null,
    openIssues: liveOps.urgentIssues.filter((issue) => !["resolved", "cancelled"].includes(issue.status)).length,
  };
}
