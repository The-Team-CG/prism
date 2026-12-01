import { derivePrismLifecycleStage, type PrismCommandInboxItem, type PrismEvent, type PrismLifecycleStage, type PrismPmcmEventAttention } from "@prism/types";
import type { AttentionLine } from "@prism/ui/event-cards";
import { daysUntil, manilaCalendarKey } from "@prism/ui/format-date";

/** Something on the event waits on PMCM; an event with only informational items is not urgent. */
export function needsPmcm(attention: PrismPmcmEventAttention | undefined): boolean {
  return pmcmWaitingCount(attention) > 0;
}

/** How many items on an event wait on PMCM; informational items do not count. */
export function pmcmWaitingCount(attention: PrismPmcmEventAttention | undefined): number {
  return attention ? attention.counts.critical + attention.counts.warning + attention.counts.attention : 0;
}

const byDate = (a: PrismEvent, b: PrismEvent) => a.eventDate.localeCompare(b.eventDate);

/** The stages PMCM works events through, in lifecycle order: the Events page's strip. */
export const EVENT_WORK_STAGES: PrismLifecycleStage[] = ["briefing_proposal", "conforme", "planning", "event_day", "closure_archive"];

/** The list's group order: what is happening now first, then what comes soonest, then close-out. */
const GROUP_ORDER: PrismLifecycleStage[] = ["event_day", "planning", "conforme", "briefing_proposal", "closure_archive"];

/** Archived or cancelled: nothing left to work. */
export function isFinishedEvent(event: PrismEvent): boolean {
  return event.archived || /^cancelled$/i.test(event.status);
}

/**
 * Where an event sits on the Events page. A pre-conforme record counts with briefing and proposal; an event still
 * open after its date is owed its close-out, so it counts as post-event.
 */
export function eventWorkStage(event: PrismEvent, todayKey: string): PrismLifecycleStage {
  const stage = derivePrismLifecycleStage(event);
  if (stage !== "event_day" && stage !== "closure_archive") {
    const days = daysUntil(event.eventDate.slice(0, 10), todayKey);
    if (days !== null && days < 0) return "closure_archive";
  }
  return stage === "inquiry" ? "briefing_proposal" : stage;
}

function urgency(attention: PrismPmcmEventAttention | undefined): number {
  if (attention?.counts.critical) return 0;
  return needsPmcm(attention) ? 1 : 2;
}

export type EventStagePlan = {
  /** Events still being worked, by stage in the list's order; empty stages are left out. */
  groups: Array<{ stage: PrismLifecycleStage; events: PrismEvent[] }>;
  /** How many events each stage holds, for the strip. */
  counts: Record<PrismLifecycleStage, number>;
  /** Archived or cancelled, newest first. */
  finished: PrismEvent[];
};

/**
 * The Events page by lifecycle stage. Within a stage, events waiting on PMCM come first (anything critical before
 * the rest), then by date: soonest first, or most recent first after the event.
 */
export function planEventStages(events: PrismEvent[], todayKey: string, attention?: Map<string, PrismPmcmEventAttention>): EventStagePlan {
  const byStage = new Map<PrismLifecycleStage, PrismEvent[]>();
  const finished: PrismEvent[] = [];
  for (const event of events) {
    if (isFinishedEvent(event)) {
      finished.push(event);
      continue;
    }
    const stage = eventWorkStage(event, todayKey);
    byStage.set(stage, [...(byStage.get(stage) ?? []), event]);
  }
  const counts = Object.fromEntries(EVENT_WORK_STAGES.map((stage) => [stage, byStage.get(stage)?.length ?? 0])) as Record<PrismLifecycleStage, number>;
  const groups = GROUP_ORDER.flatMap((stage) => {
    const list = byStage.get(stage);
    if (!list?.length) return [];
    const after = stage === "closure_archive";
    list.sort((a, b) => urgency(attention?.get(a.id)) - urgency(attention?.get(b.id)) || (after ? byDate(b, a) : byDate(a, b)));
    return [{ stage, events: list }];
  });
  finished.sort((a, b) => byDate(b, a));
  return { groups, counts, finished };
}

/** A waiting item is worth chasing once it has sat this many days. */
const STALE_DAYS = 3;

const days = (count: number) => `${count} day${count === 1 ? "" : "s"}`;

function dueAge(left: number | null): Pick<AttentionLine, "age" | "late"> {
  if (left === null) return {};
  if (left < 0) return { age: `overdue ${days(-left)}`, late: true };
  if (left === 0) return { age: "due today", late: true };
  return { age: left === 1 ? "due tomorrow" : `due in ${days(left)}` };
}

function waitingAge(waited: number | null): Pick<AttentionLine, "age" | "late"> {
  if (waited === null) return {};
  if (waited <= 0) return { age: "new today" };
  return { age: `waiting ${days(waited)}`, late: waited >= STALE_DAYS };
}

/**
 * How long an Inbox item has waited, or when it is due, in Philippine calendar days: a due date says how close or
 * late it is ("due tomorrow", "overdue 2 days"); otherwise the age since it arrived ("waiting 6 days").
 */
export function attentionAge(item: Pick<PrismCommandInboxItem, "dueAt" | "createdAt">, todayKey: string): Pick<AttentionLine, "age" | "late"> {
  if (item.dueAt) return dueAge(daysUntil(manilaCalendarKey(item.dueAt), todayKey));
  if (item.createdAt) return waitingAge(daysUntil(todayKey, manilaCalendarKey(item.createdAt)));
  return {};
}

/** The Inbox items an event card lists, as card lines that open the work and say how long each has waited. */
export function attentionLines(items: PrismCommandInboxItem[], todayKey: string): AttentionLine[] {
  return items.map((item) => ({ id: item.id, severity: item.severity, text: item.label, detail: item.description || undefined, href: item.href, ...attentionAge(item, todayKey) }));
}
