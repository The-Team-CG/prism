import { derivePrismLifecycleStage, isPrismCloseOutOwed, type PrismCommandInboxItem, type PrismEvent, type PrismLifecycleStage, type PrismPmcmEventAttention } from "@prism/types";
import type { AttentionLine } from "@prism/ui/event-cards";
import { daysUntil, manilaCalendarKey } from "@prism/ui/format-date";

export function needsPmcm(attention: PrismPmcmEventAttention | undefined): boolean {
  return pmcmWaitingCount(attention) > 0;
}

export function pmcmWaitingCount(attention: PrismPmcmEventAttention | undefined): number {
  return attention ? attention.counts.critical + attention.counts.warning + attention.counts.attention : 0;
}

const byDate = (a: PrismEvent, b: PrismEvent) => a.eventDate.localeCompare(b.eventDate);

export const EVENT_WORK_STAGES: PrismLifecycleStage[] = ["briefing_proposal", "conforme", "planning", "event_day", "closure_archive"];

const GROUP_ORDER: PrismLifecycleStage[] = ["event_day", "planning", "conforme", "briefing_proposal", "closure_archive"];

export function isFinishedEvent(event: PrismEvent): boolean {
  return event.archived || /^cancelled$/i.test(event.status);
}

export function eventWorkStage(event: PrismEvent): PrismLifecycleStage {
  const stage = derivePrismLifecycleStage(event);
  return stage === "inquiry" ? "briefing_proposal" : stage;
}

function urgency(event: PrismEvent, attention: PrismPmcmEventAttention | undefined, todayKey: string): number {
  if (attention?.counts.critical || isPrismCloseOutOwed(event, todayKey)) return 0;
  return needsPmcm(attention) ? 1 : 2;
}

export type EventStagePlan = {
  groups: Array<{ stage: PrismLifecycleStage; events: PrismEvent[] }>;
  counts: Record<PrismLifecycleStage, number>;
  finished: PrismEvent[];
};

export function planEventStages(events: PrismEvent[], todayKey: string, attention?: Map<string, PrismPmcmEventAttention>): EventStagePlan {
  const byStage = new Map<PrismLifecycleStage, PrismEvent[]>();
  const finished: PrismEvent[] = [];
  for (const event of events) {
    if (isFinishedEvent(event)) {
      finished.push(event);
      continue;
    }
    const stage = eventWorkStage(event);
    byStage.set(stage, [...(byStage.get(stage) ?? []), event]);
  }
  const counts = Object.fromEntries(EVENT_WORK_STAGES.map((stage) => [stage, byStage.get(stage)?.length ?? 0])) as Record<PrismLifecycleStage, number>;
  const groups = GROUP_ORDER.flatMap((stage) => {
    const list = byStage.get(stage);
    if (!list?.length) return [];
    const after = stage === "closure_archive";
    list.sort((a, b) => urgency(a, attention?.get(a.id), todayKey) - urgency(b, attention?.get(b.id), todayKey) || (after ? byDate(b, a) : byDate(a, b)));
    return [{ stage, events: list }];
  });
  finished.sort((a, b) => byDate(b, a));
  return { groups, counts, finished };
}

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

export function attentionAge(item: Pick<PrismCommandInboxItem, "dueAt" | "createdAt">, todayKey: string): Pick<AttentionLine, "age" | "late"> {
  if (item.dueAt) return dueAge(daysUntil(manilaCalendarKey(item.dueAt), todayKey));
  if (item.createdAt) return waitingAge(daysUntil(todayKey, manilaCalendarKey(item.createdAt)));
  return {};
}

export function attentionLines(items: PrismCommandInboxItem[], todayKey: string): AttentionLine[] {
  return items.map((item) => ({ id: item.id, severity: item.severity, text: item.label, detail: item.description || undefined, href: item.href, ...attentionAge(item, todayKey) }));
}
