"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Archive, CalendarDays, ChevronRight, CircleCheck, CircleDot, Clock3, FilePen, FileSignature, FileText, ListChecks, MessageSquareText, Radio, Search, TriangleAlert, type LucideIcon } from "lucide-react";
import { cx, useListFilter, RouteLink } from "@/features/pmcm-kit";
import { PRISM_LIFECYCLE_STAGE_LABELS, isPrismCloseOutOwed, type PrismEvent, type PrismLifecycleStage, type PrismPmcmEventAttention } from "@prism/types";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import { EventCover, eventCountdown } from "@prism/ui/event-cards";
import { formatPeso } from "@prism/ui/payment-track";
import { useEventCoverUrl } from "@/features/pmcm-overview";
import { eventWorkspaceHref } from "../../model/event-dashboard-routing";
import { EVENT_WORK_STAGES, attentionLines, needsPmcm, planEventStages } from "../../model/event-card-groups";
import { WorkspaceRouteTabs } from "./workspace-sub-tabs";

export const EVENT_REGISTER_VIEWS = [
  { href: "/dashboard/events", label: "All events" },
  { href: "/dashboard/events/upcoming", label: "Upcoming" },
  { href: "/dashboard/events/ongoing", label: "In progress" },
  { href: "/dashboard/events/completed", label: "Completed" },
  { href: "/dashboard/events/cancelled", label: "Cancelled" },
  { href: "/dashboard/events?part=archive", label: "Archive" },
] as const;

/** Rows a stage shows before "Show more"; a search shows every match. */
const GROUP_PREVIEW = 5;

export type EventMoney = { billed: number; paid: number; checking: number };

/** Counts that say an event has something to read or collect, beyond the one thing it needs. */
export type EventActivity = { messages?: number; files?: number };

export type EventRegisterData = {
  /** The Inbox's items per event; undefined until that read arrives. */
  attention?: Map<string, PrismPmcmEventAttention>;
  money?: Map<string, EventMoney>;
  /** How many events each view tab holds, keyed by the tab's address. */
  viewCounts?: Record<string, number>;
  /** Unread messages and still-open file requirements per event, once those reads arrive. */
  activity?: Map<string, EventActivity>;
};

const STAGE_ICON: Record<PrismLifecycleStage, { icon: LucideIcon; tone: string }> = {
  inquiry: { icon: FilePen, tone: "text-info" },
  briefing_proposal: { icon: FilePen, tone: "text-info" },
  conforme: { icon: FileSignature, tone: "text-primary" },
  planning: { icon: ListChecks, tone: "text-attention" },
  event_day: { icon: Radio, tone: "text-danger" },
  closure_archive: { icon: Archive, tone: "text-success" },
};

function matches(event: PrismEvent, query: string) {
  const text = `${event.eventName} ${event.clientName} ${event.venue ?? ""}`.toLowerCase();
  return text.includes(query.trim().toLowerCase());
}

const FIELD = "h-9 rounded-md border border-border bg-card text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30";

/** The one toolbar for every events view: which events, any extra filter, and search. */
export function EventRegisterToolbar({ activeId, query, onQuery, counts, filter }: { activeId: string; query?: string; onQuery?: (value: string) => void; counts?: Record<string, number>; filter?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <WorkspaceRouteTabs label="Event views" tabs={EVENT_REGISTER_VIEWS.map((view) => ({ id: view.href, label: view.label, href: view.href, count: counts?.[view.href] }))} activeId={activeId} />
      {filter || onQuery ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {filter}
          {onQuery ? (
            <label className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query ?? ""}
                onChange={(event) => onQuery(event.target.value)}
                placeholder="Find an event, client or venue"
                aria-label="Find an event, client or venue"
                className={cx(FIELD, "w-full pl-9 pr-3")}
              />
            </label>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NoEvents({ query }: { query: string }) {
  return (
    <Empty className="rounded-xl border border-border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon"><CalendarDays /></EmptyMedia>
        <EmptyTitle>{query ? "No event matches" : "No events in this view"}</EmptyTitle>
        <EmptyDescription>{query ? "Try a client, venue or part of the event name." : "An event starts when PMCM accepts its inquiry."}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** What a stage's events need from PMCM, for the strip: anything urgent, then anything waiting, else on track. */
function stageSignal(events: PrismEvent[], attention: Map<string, PrismPmcmEventAttention> | undefined): { text: string; tone: string } | null {
  if (!attention || events.length === 0) return null;
  const urgent = events.filter((event) => (attention.get(event.id)?.counts.critical ?? 0) > 0).length;
  if (urgent) return { text: `${urgent} urgent`, tone: "text-danger" };
  const waiting = events.filter((event) => needsPmcm(attention.get(event.id))).length;
  if (waiting) return { text: `${waiting} need${waiting === 1 ? "s" : ""} you`, tone: "text-attention" };
  return { text: "On track", tone: "text-muted-foreground" };
}

/** The five working stages with how many events each holds and what they need; picking one narrows the list to it. */
function StageStrip({ counts, byStage, attention, active, onPick }: {
  counts: Record<PrismLifecycleStage, number>;
  byStage: Map<PrismLifecycleStage, PrismEvent[]>;
  attention?: Map<string, PrismPmcmEventAttention>;
  active: PrismLifecycleStage | null;
  onPick: (stage: PrismLifecycleStage | null) => void;
}) {
  return (
    <div role="group" aria-label="Events by stage" className="grid grid-cols-5 overflow-hidden rounded-2xl border border-border bg-card max-md:grid-cols-3 max-sm:flex max-sm:overflow-x-auto">
      {EVENT_WORK_STAGES.map((stage) => {
        const look = STAGE_ICON[stage];
        const signal = stageSignal(byStage.get(stage) ?? [], attention);
        const on = active === stage;
        return (
          <button
            key={stage}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(on ? null : stage)}
            className={cx(
              "grid min-w-36 gap-1 border-l border-border px-4 py-3 text-left transition-colors first:border-l-0 hover:bg-muted/50 max-sm:shrink-0",
              on && "bg-primary-soft shadow-[inset_0_-3px_0_var(--primary)]",
            )}
          >
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><look.icon aria-hidden className={cx("size-3.5", look.tone)} />{PRISM_LIFECYCLE_STAGE_LABELS[stage]}</span>
            <span className="font-heading text-2xl font-bold leading-none text-foreground tabular-nums">{counts[stage]}</span>
            <span className={cx("text-xs font-medium", signal?.tone ?? "text-transparent")}>{signal?.text ?? " "}</span>
          </button>
        );
      })}
    </div>
  );
}

/** "in 9 days", "today", "6 days ago". */
function whenText(eventDate: string, todayKey: string): string {
  const countdown = eventCountdown(eventDate, todayKey);
  if (!countdown) return "";
  if (countdown.days === 0) return "today";
  if (countdown.days > 0) return `in ${plural(countdown.days, "day")}`;
  return `${plural(-countdown.days, "day")} ago`;
}

/** The one thing an event needs from PMCM, or that it is on track; nothing until the Inbox read arrives. */
/** Unread messages and open file requirements, each a small icon and number; nothing when both are clear. */
function ActivityCounts({ activity }: { activity?: EventActivity }) {
  const messages = activity?.messages ?? 0;
  const files = activity?.files ?? 0;
  if (!messages && !files) return null;
  return (
    <span className="flex items-center gap-3 text-xs text-muted-foreground">
      {messages ? <span className="inline-flex items-center gap-1" aria-label={`${messages} unread ${messages === 1 ? "message" : "messages"}`}><MessageSquareText aria-hidden className="size-3.5" />{messages}</span> : null}
      {files ? <span className="inline-flex items-center gap-1" aria-label={`${files} open file ${files === 1 ? "requirement" : "requirements"}`}><FileText aria-hidden className="size-3.5" />{files}</span> : null}
    </span>
  );
}

function EventSignal({ event, attention, loaded, todayKey }: { event: PrismEvent; attention?: PrismPmcmEventAttention; loaded: boolean; todayKey: string }) {
  // A past date with no recorded end outranks everything: the event is owed its close-out.
  if (isPrismCloseOutOwed(event, todayKey)) return <span className="flex items-center gap-1.5 text-xs font-semibold text-danger"><Archive aria-hidden className="size-3.5 shrink-0" />Date passed · start the close-out</span>;
  if (!loaded) return null;
  if (!attention || !needsPmcm(attention)) {
    return <span className="flex items-center gap-1.5 text-xs font-semibold text-success"><CircleCheck aria-hidden className="size-3.5" />On track</span>;
  }
  const [line] = attentionLines(attention.top, todayKey);
  const critical = line.severity === "critical";
  const Icon = critical ? TriangleAlert : line.late ? Clock3 : CircleDot;
  const more = attention.total - 1;
  return (
    <span className={cx("flex min-w-0 items-center gap-1.5 text-xs font-semibold", critical || line.late ? "text-danger" : "text-attention")}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate">{line.text}</span>
      {more > 0 ? <span className="shrink-0 font-normal text-muted-foreground">+{more}</span> : null}
    </span>
  );
}

function PaidCell({ money }: { money?: EventMoney }) {
  if (!money) return <span />;
  if (money.billed <= 0) return <span className="text-xs text-muted-foreground">Not billed yet</span>;
  const paid = Math.min(1, money.paid / money.billed);
  return (
    <span className="grid gap-1">
      <span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-success" style={{ width: `${paid * 100}%` }} /></span>
      <span className="truncate text-xs tabular-nums text-muted-foreground">{paid >= 1 ? "Paid in full" : `${formatPeso(money.paid)} of ${formatPeso(money.billed)}`}</span>
    </span>
  );
}

const ROW_GRID = "grid grid-cols-[44px_minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_16px] items-center gap-4 max-lg:grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)_16px] max-sm:grid-cols-[44px_minmax(0,1fr)_16px] max-sm:gap-3";

/** One event as a row: its cover, name and client, when it is, what is paid, and the one thing it needs. */
function EventRow({ event, data, todayKey, muted, onOpenEvent }: { event: PrismEvent; data: EventRegisterData; todayKey: string; muted?: boolean; onOpenEvent: (id: string) => void }) {
  const coverUrl = useEventCoverUrl(event.id, event.coverObjectId);
  const when = whenText(event.eventDate, todayKey);
  return (
    <li className={cx("relative border-t border-border px-4 py-3 transition-colors hover:bg-muted/40", ROW_GRID, muted && "opacity-70")}>
      <span aria-hidden className="size-11 overflow-hidden rounded-xl"><EventCover eventType={event.eventType} imageUrl={coverUrl} small className="h-full" /></span>
      <span className="min-w-0">
        <RouteLink
          href={eventWorkspaceHref(event.id)}
          onNavigate={() => onOpenEvent(event.id)}
          className="block truncate text-sm font-semibold text-foreground after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {event.eventName}
        </RouteLink>
        <span className="block truncate text-xs text-muted-foreground">{[event.clientName, event.venue].filter(Boolean).join(" · ")}</span>
        <span className="block truncate text-xs text-muted-foreground sm:hidden">{formatPortalDate(event.eventDate)} · {when}</span>
        <span className="mt-1 hidden gap-3 max-lg:flex max-lg:flex-wrap max-lg:items-center"><EventSignal event={event} attention={data.attention?.get(event.id)} loaded={data.attention !== undefined} todayKey={todayKey} /><ActivityCounts activity={data.activity?.get(event.id)} /></span>
      </span>
      <span className="min-w-0 max-sm:hidden">
        <span className="block text-sm font-medium text-foreground">{formatPortalDate(event.eventDate)}</span>
        <span className="block text-xs text-muted-foreground">{when}</span>
      </span>
      <span className="max-lg:hidden"><PaidCell money={data.money?.get(event.id)} /></span>
      <span className="grid min-w-0 gap-1 max-lg:hidden"><EventSignal event={event} attention={data.attention?.get(event.id)} loaded={data.attention !== undefined} todayKey={todayKey} /><ActivityCounts activity={data.activity?.get(event.id)} /></span>
      <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
    </li>
  );
}

const SHOW_MORE = "w-full border-t border-border px-4 py-2.5 text-left text-sm font-medium text-primary hover:bg-muted/40";

/** One stage's events under its heading, the first few shown. */
function StageGroup({ stage, events, data, todayKey, query, onOpenEvent }: { stage: PrismLifecycleStage; events: PrismEvent[]; data: EventRegisterData; todayKey: string; query: string; onOpenEvent: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const look = STAGE_ICON[stage];
  const shown = all || query ? events : events.slice(0, GROUP_PREVIEW);
  const id = `events-stage-${stage}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-2 border-t border-border bg-background/70 px-4 py-2.5 text-sm font-semibold text-foreground">
        <look.icon aria-hidden className={cx("size-4", look.tone)} />
        {PRISM_LIFECYCLE_STAGE_LABELS[stage]}
        <span className="font-normal tabular-nums text-muted-foreground">{events.length}</span>
      </h2>
      <ul>{shown.map((event) => <EventRow key={event.id} event={event} data={data} todayKey={todayKey} onOpenEvent={onOpenEvent} />)}</ul>
      {shown.length < events.length ? (
        <button type="button" onClick={() => setAll(true)} className={SHOW_MORE}>Show {events.length - shown.length} more in {PRISM_LIFECYCLE_STAGE_LABELS[stage]}</button>
      ) : null}
    </section>
  );
}

/** Archived and cancelled events, folded until asked for (open while searching or with nothing else to show). */
function FinishedEvents({ events, data, todayKey, open, onShow, onOpenEvent }: { events: PrismEvent[]; data: EventRegisterData; todayKey: string; open: boolean; onShow: () => void; onOpenEvent: (id: string) => void }) {
  return (
    <section aria-labelledby="events-finished" className="overflow-hidden rounded-2xl border border-border bg-card">
      <h2 id="events-finished" className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-foreground">
        Archived and cancelled<span className="font-normal tabular-nums text-muted-foreground">{events.length}</span>
      </h2>
      {open ? (
        <ul>{events.map((event) => <EventRow key={event.id} event={event} data={{ ...data, attention: undefined }} todayKey={todayKey} muted onOpenEvent={onOpenEvent} />)}</ul>
      ) : (
        <button type="button" aria-expanded={false} onClick={onShow} className={SHOW_MORE}>Show {plural(events.length, "event")}</button>
      )}
    </section>
  );
}

function RegisterStatus({ total, query }: { total: number; query: string }) {
  return <p role="status" className="sr-only">{total} event{total === 1 ? "" : "s"} in this view{query ? ` matching “${query}”` : ""}</p>;
}

/**
 * Every event by lifecycle stage: a strip of the five working stages with their counts and what they need (pick one
 * to narrow the list), then one list grouped by stage, what is on now first. Each row says when, what is paid and
 * the one thing the event needs. Archived and cancelled events sit folded at the end.
 */
export function EventRegister({ events, data = {}, onOpenEvent }: { events: PrismEvent[]; data?: EventRegisterData; onOpenEvent: (id: string) => void }) {
  const pathname = usePathname();
  const [query, setQuery] = useListFilter("q");
  const [stage, setStage] = useState<PrismLifecycleStage | null>(null);
  const [showFinished, setShowFinished] = useState(false);
  const todayKey = manilaDateKey();
  const plan = planEventStages(events.filter((event) => matches(event, query)), todayKey, data.attention);
  const byStage = new Map(plan.groups.map((group) => [group.stage, group.events]));
  const groups = stage ? plan.groups.filter((group) => group.stage === stage) : plan.groups;
  const active = plan.groups.reduce((sum, group) => sum + group.events.length, 0);
  const total = active + plan.finished.length;
  const finishedOpen = showFinished || Boolean(query) || active === 0;
  return (
    <div className="grid gap-5">
      <EventRegisterToolbar activeId={pathname} query={query} onQuery={setQuery} counts={data.viewCounts} />
      <RegisterStatus total={total} query={query} />
      {active > 0 ? <StageStrip counts={plan.counts} byStage={byStage} attention={data.attention} active={stage} onPick={setStage} /> : null}
      {total === 0 ? <NoEvents query={query} /> : null}
      {groups.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card [&>section:first-of-type>h2]:border-t-0">
          {groups.map((group) => <StageGroup key={group.stage} stage={group.stage} events={group.events} data={data} todayKey={todayKey} query={query} onOpenEvent={onOpenEvent} />)}
        </div>
      ) : null}
      {!stage && plan.finished.length > 0 ? (
        <FinishedEvents events={plan.finished} data={data} todayKey={todayKey} open={finishedOpen} onShow={() => setShowFinished(true)} onOpenEvent={onOpenEvent} />
      ) : null}
    </div>
  );
}
