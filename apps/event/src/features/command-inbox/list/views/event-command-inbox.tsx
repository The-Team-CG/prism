import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  BadgeCheck, Building2, CalendarCheck, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, ClipboardCheck, Clock3, FileSignature, FileText, Inbox, LayoutGrid,
  MapPinned, MessageSquareText, Radio, ReceiptText, RotateCcw, Sparkles, Truck, UsersRound, type LucideIcon,
} from "lucide-react";
import type { PrismCommandInboxItem, PrismCommandInboxKind, PrismPmcmCommandInbox } from "@prism/types";
import { daysUntil, dueLabel, formatPortalDate, formatPortalDateTime, formatPortalTime, manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import { BesideDetailsPanel, DetailsPanel, FactGrid, OverlayIcon, type OverlayTone } from "@prism/ui/overlay";
import { Button } from "@prism/ui/components/button";
import { EmptyState } from "@prism/ui/components/empty-state";
import { LoadingState } from "@prism/ui/components/loading-state";
import { cx } from "@/features/pmcm-kit";
import { selectCommandInboxTriage } from "../model/command-inbox-selectors";
import { COMMAND_INBOX_AREA_LABEL, commandInboxActionLabel } from "../model/command-inbox-labels";
import { SuggestionPanel } from "../../decide-suggestion/views/suggestion-panel";
import { suggestionTopicLook } from "../../decide-suggestion/model/suggestion-topic";

const KIND_ICON: Record<PrismCommandInboxKind, LucideIcon> = {
  inquiry: FileSignature, conforme: FileSignature, briefing: ClipboardCheck, billing: ReceiptText, document: FileText, floorplan: MapPinned, approval: BadgeCheck,
  supplier: Truck, coordinator: UsersRound, closure: CalendarCheck, live_ops: Radio, change_request: Building2, addendum: FileSignature, feedback: MessageSquareText,
  suggestion: Sparkles,
  done_for_you: BadgeCheck,
};

const SEVERITY_TONE: Record<PrismCommandInboxItem["severity"], OverlayTone> = { critical: "danger", warning: "warning", attention: "info", info: "neutral" };

type Filter = "all" | "suggestions" | "blockers" | "money" | "event";
type WhenTone = "late" | "soon" | "quiet";

export function inboxRowWhen(item: Pick<PrismCommandInboxItem, "dueAt" | "createdAt" | "severity">, todayKey: string): { label: string; tone: WhenTone; title?: string } | null {
  const days = item.dueAt ? daysUntil(manilaCalendarKey(item.dueAt), todayKey) : null;
  if (days !== null && item.dueAt) {
    const tone: WhenTone = days < 0 || (item.severity === "critical" && days === 0) ? "late" : days <= 1 ? "soon" : "quiet";
    return { label: dueLabel(days), tone, title: formatPortalDateTime(item.dueAt) };
  }
  if (!item.createdAt) return null;
  return { label: `Added ${formatPortalDate(item.createdAt)}`, tone: "quiet", title: formatPortalDateTime(item.createdAt) };
}

const WHEN_TONE: Record<WhenTone, string> = { late: "font-semibold text-danger", soon: "font-semibold text-attention", quiet: "text-muted-foreground" };

const CLUSTER_MIN = 3;

export function clusterInboxItems(items: PrismCommandInboxItem[]) {
  const clusters: PrismCommandInboxItem[][] = [];
  const byKey = new Map<string, PrismCommandInboxItem[]>();
  for (const item of items) {
    const key = `${item.kind}:${item.label}`;
    const cluster = byKey.get(key);
    if (cluster) cluster.push(item);
    else {
      const next = [item];
      byKey.set(key, next);
      clusters.push(next);
    }
  }
  return clusters.flatMap((cluster) => (cluster.length >= CLUSTER_MIN ? [cluster] : cluster.map((item) => [item])));
}

type Bucket = { id: string; title: string; items: PrismCommandInboxItem[] };

export function inboxBuckets(items: PrismCommandInboxItem[], todayKey: string): Bucket[] {
  const buckets: Bucket[] = [
    { id: "overdue", title: "Overdue", items: [] },
    { id: "today", title: "Today", items: [] },
    { id: "week", title: "This week", items: [] },
    { id: "later", title: "Later", items: [] },
    { id: "undated", title: "No due date", items: [] },
  ];
  const [overdue, today, week, later, undated] = buckets;
  for (const item of items) {
    const days = item.dueAt ? daysUntil(manilaCalendarKey(item.dueAt), todayKey) : null;
    if (days === null) (item.severity === "critical" ? today : undated).items.push(item);
    else if (days < 0) overdue.items.push(item);
    else if (days === 0) today.items.push(item);
    else if (days <= 7) week.items.push(item);
    else later.items.push(item);
  }
  return buckets.filter((bucket) => bucket.items.length > 0);
}

function rowLook(item: PrismCommandInboxItem): { icon: LucideIcon; tone: OverlayTone } {
  if (item.kind === "suggestion") return suggestionTopicLook(item.suggestion?.topic);
  return { icon: KIND_ICON[item.kind] ?? Inbox, tone: SEVERITY_TONE[item.severity] };
}

function InboxRow({ item, todayKey, selected, onSelect }: { item: PrismCommandInboxItem; todayKey: string; selected: boolean; onSelect: (item: PrismCommandInboxItem) => void }) {
  const when = inboxRowWhen(item, todayKey);
  const look = rowLook(item);
  return (
    <li data-testid="command-inbox-row">
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        onClick={() => onSelect(item)}
        className={cx("flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50", selected && "bg-primary-soft shadow-[inset_3px_0_0_var(--primary)] hover:bg-primary-soft")}
      >
        <OverlayIcon icon={look.icon} tone={look.tone} className="size-9 rounded-lg [&>svg]:size-4" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{item.label}</span>
          <span className="block truncate text-xs text-muted-foreground">{[item.eventName ?? item.suggestion?.about ?? COMMAND_INBOX_AREA_LABEL[item.kind], item.clientName].filter(Boolean).join(" · ")}</span>
        </span>
        {when ? <span title={when.title} className={cx("shrink-0 text-xs", WHEN_TONE[when.tone])}>{when.label}</span> : null}
      </button>
    </li>
  );
}

function InboxCluster({ items, todayKey, selectedId, onSelect }: { items: PrismCommandInboxItem[]; todayKey: string; selectedId: string | null; onSelect: (item: PrismCommandInboxItem) => void }) {
  const [open, setOpen] = useState(items.some((item) => item.id === selectedId));
  const [first] = items;
  const look = rowLook(first);
  const events = new Set(items.map((item) => item.eventName).filter(Boolean)).size;
  return (
    <li data-testid="command-inbox-cluster">
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50">
        <OverlayIcon icon={look.icon} tone={look.tone} className="size-9 rounded-lg [&>svg]:size-4" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{items.length} × {first.label}</span>
          <span className="block truncate text-xs text-muted-foreground">{COMMAND_INBOX_AREA_LABEL[first.kind]}{events > 0 ? ` · across ${events} event${events === 1 ? "" : "s"}` : ""}</span>
        </span>
        <ChevronRight aria-hidden className={cx("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
      </button>
      {open ? <ul className="border-t border-border bg-background/40 pl-6">{items.map((item) => <InboxRow key={item.id} item={item} todayKey={todayKey} selected={item.id === selectedId} onSelect={onSelect} />)}</ul> : null}
    </li>
  );
}

function InboxGroup({ id, title, items, todayKey, selectedId, onSelect, folded = false }: {
  id: string;
  title: string;
  items: PrismCommandInboxItem[];
  todayKey: string;
  selectedId: string | null;
  onSelect: (item: PrismCommandInboxItem) => void;
  folded?: boolean;
}) {
  const [open, setOpen] = useState(!folded);
  return (
    <section aria-labelledby={id}>
      <h2 className="border-t border-border bg-background/70 px-4 py-2 text-xs font-semibold text-muted-foreground first:border-t-0">
        {folded ? (
          <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex items-center gap-1.5">
            <ChevronRight aria-hidden className={cx("size-3.5 transition-transform", open && "rotate-90")} />
            <span id={id}>{title}</span> · {items.length}
          </button>
        ) : <><span id={id}>{title}</span> · {items.length}</>}
      </h2>
      {open ? (
        <ul className="divide-y divide-border">
          {clusterInboxItems(items).map((cluster) => cluster.length === 1
            ? <InboxRow key={cluster[0].id} item={cluster[0]} todayKey={todayKey} selected={cluster[0].id === selectedId} onSelect={onSelect} />
            : <InboxCluster key={cluster[0].id} items={cluster} todayKey={todayKey} selectedId={selectedId} onSelect={onSelect} />)}
        </ul>
      ) : null}
    </section>
  );
}

function groupByEvent(items: PrismCommandInboxItem[]) {
  const groups = new Map<string, { key: string; title: string; items: PrismCommandInboxItem[] }>();
  for (const item of items) {
    const key = item.eventId ?? "no-event";
    const group = groups.get(key) ?? { key, title: [item.eventName ?? "Not linked to an event", item.clientName].filter(Boolean).join(" · "), items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()];
}

const PANEL_ACTION = "inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors";

function InboxItemFooter({ item }: { item: PrismCommandInboxItem }) {
  return (
    <>
      {item.eventId ? <Link href={`/dashboard/events/${encodeURIComponent(item.eventId)}/overview`} className={cx(PANEL_ACTION, "border border-border bg-card text-foreground hover:bg-muted")}>Open event</Link> : null}
      {item.href ? <Link href={item.href} className={cx(PANEL_ACTION, "bg-primary text-primary-foreground hover:opacity-90")}>{commandInboxActionLabel(item)}</Link> : null}
    </>
  );
}

function InboxItemBody({ item, todayKey }: { item: PrismCommandInboxItem; todayKey: string }) {
  const when = inboxRowWhen(item, todayKey);
  return (
    <div className="grid gap-4">
      {item.severity === "critical" ? <p className="flex items-center gap-2 text-sm font-semibold text-danger"><CircleAlert aria-hidden className="size-4" />Blocks the event until it is handled</p> : null}
      <FactGrid facts={[
        { icon: LayoutGrid, label: "Area", value: COMMAND_INBOX_AREA_LABEL[item.kind] },
        ...(when ? [{ icon: Clock3, label: item.dueAt ? "Due" : "Added", value: <span className={WHEN_TONE[when.tone]}>{when.label}</span> }] : []),
        ...(item.dueAt ? [{ icon: CalendarDays, label: "Due date", value: formatPortalDateTime(item.dueAt) }] : []),
      ]} />
      {item.description ? <p className="text-sm text-muted-foreground">{item.description}</p> : null}
    </div>
  );
}

function inboxItemHead(item: PrismCommandInboxItem) {
  return {
    icon: KIND_ICON[item.kind] ?? Inbox,
    iconTone: SEVERITY_TONE[item.severity],
    title: item.label,
    description: [item.eventName, item.clientName].filter(Boolean).join(" · ") || COMMAND_INBOX_AREA_LABEL[item.kind],
  };
}

function InboxItemPanel({ item, todayKey, onClose, onDecided }: { item: PrismCommandInboxItem | null; todayKey: string; onClose: () => void; onDecided: () => void }) {
  if (item?.kind === "suggestion") {
    return <SuggestionPanel key={item.id} item={item} onClose={onClose} onDecided={() => { onClose(); onDecided(); }} />;
  }
  const head = item ? inboxItemHead(item) : null;
  return (
    <DetailsPanel
      open={item !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      icon={head?.icon}
      iconTone={head?.iconTone}
      title={head?.title ?? ""}
      description={head?.description}
      footer={item ? <InboxItemFooter item={item} /> : undefined}
    >
      {item ? <InboxItemBody item={item} todayKey={todayKey} /> : null}
    </DetailsPanel>
  );
}

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "suggestions", label: "Needs your OK" },
  { id: "blockers", label: "Blockers" },
  { id: "money", label: "Money" },
  { id: "event", label: "By event" },
];

function InboxToolbar({ inbox, loadFailed, filter, counts, onFilter, onRefresh }: {
  inbox: PrismPmcmCommandInbox | null;
  loadFailed: boolean;
  filter: Filter;
  counts: Partial<Record<Filter, number>>;
  onFilter: (value: Filter) => void;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="Show" className="flex gap-0.5 rounded-lg bg-muted p-1">
        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={filter === option.id}
            onClick={() => onFilter(option.id)}
            className={cx("rounded-md px-3 py-1 text-xs font-semibold transition-colors", filter === option.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            {option.label}
            {counts[option.id] !== undefined ? <span className="ml-1 font-normal text-muted-foreground">{counts[option.id]}</span> : null}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">{inbox ? `Updated ${formatPortalTime(inbox.generatedAt)}` : loadFailed ? "Updates unavailable" : "Loading updates…"}</span>
        <Button variant="ghost" size="sm" onClick={onRefresh} aria-label="Refresh inbox"><RotateCcw className="size-3.5" aria-hidden /></Button>
      </div>
    </div>
  );
}

function InboxPager({ inbox, onPageChange }: { inbox: PrismPmcmCommandInbox | null; onPageChange: (page: number) => void }) {
  if (!inbox || (inbox.page.index === 0 && !inbox.page.hasMore)) return null;
  return (
    <nav aria-label="Inbox pages" className="flex items-center justify-end gap-2 text-sm">
      <span className="mr-auto text-xs text-muted-foreground">Page {inbox.page.index + 1}</span>
      <Button variant="outline" size="sm" disabled={inbox.page.index === 0} onClick={() => onPageChange(inbox.page.index - 1)} aria-label="Previous page">
        <ChevronLeft className="size-4" aria-hidden /> Previous
      </Button>
      <Button variant="outline" size="sm" disabled={!inbox.page.hasMore} onClick={() => onPageChange(inbox.page.index + 1)} aria-label="Next page">
        Next <ChevronRight className="size-4" aria-hidden />
      </Button>
    </nav>
  );
}

type InboxListGroup = { id: string; title: string; items: PrismCommandInboxItem[] };

const NEEDS_YOUR_OK = "Needs your OK";

function inboxGroups(filter: Filter, lists: { urgent: PrismCommandInboxItem[]; money: PrismCommandInboxItem[]; actionable: PrismCommandInboxItem[]; suggestions: PrismCommandInboxItem[] }, todayKey: string): InboxListGroup[] {
  if (filter === "event") return groupByEvent(lists.actionable).map((group) => ({ id: `command-inbox-event-${group.key}`, title: group.title, items: group.items }));
  const suggestions = lists.suggestions.length > 0 ? [{ id: "command-inbox-suggestions", title: NEEDS_YOUR_OK, items: lists.suggestions }] : [];
  if (filter === "suggestions") return suggestions;
  const shown = filter === "blockers" ? lists.urgent : filter === "money" ? lists.money : lists.actionable.filter((item) => item.kind !== "suggestion");
  const buckets = inboxBuckets(shown, todayKey).map((bucket) => ({ id: `command-inbox-${bucket.id}`, title: bucket.title, items: bucket.items }));
  return filter === "all" ? [...suggestions, ...buckets] : buckets;
}

type InboxList = {
  groups: InboxListGroup[];
  reference: PrismCommandInboxItem[];
  todayKey: string;
  selectedId: string | null;
  onSelect: (item: PrismCommandInboxItem) => void;
  filter: Filter;
  onShowAll: () => void;
};

const FILTER_EMPTY: Record<Filter, { title: string; description: string }> = {
  all: { title: "Nothing to act on", description: "Everything open is reference only. New inquiries, approvals and blockers appear here." },
  suggestions: { title: "Nothing needs your OK", description: "Drafts PRISM prepares for PMCM approval appear here." },
  blockers: { title: "No blockers", description: "Urgent issues that stop an event moving forward appear here." },
  money: { title: "Nothing on money", description: "Billing, receipts and payments that need PMCM appear here." },
  event: { title: "Nothing to act on", description: "Open work, grouped by event, appears here." },
};

function InboxBody({ inbox, loadFailed, empty, list, doneForYou, onRefresh }: { inbox: PrismPmcmCommandInbox | null; loadFailed: boolean; empty: boolean; list: InboxList; doneForYou: PrismCommandInboxItem[]; onRefresh: () => void }) {
  if (!inbox && !loadFailed) return <section className="rounded-2xl border border-border bg-card px-6 py-3"><LoadingState label="Loading command inbox…" shape="list" rows={5} /></section>;
  if (!inbox) {
    return (
      <section role="alert" className="rounded-2xl border border-border bg-card p-6">
        <p className="text-sm font-semibold text-foreground">Could not load inbox</p>
        <p className="mt-1 text-sm text-muted-foreground">The command inbox did not respond.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onRefresh}>Retry</Button>
      </section>
    );
  }
  if (empty) {
    return (
      <EmptyState icon={BadgeCheck} framed className="rounded-2xl" title="No pending actions" description="Nothing needs PMCM right now. New inquiries, approvals and event blockers appear here." />
    );
  }
  const { groups, reference, todayKey, selectedId, onSelect, filter, onShowAll } = list;
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      {groups.map((group) => <InboxGroup key={group.id} id={group.id} title={group.title} items={group.items} todayKey={todayKey} selectedId={selectedId} onSelect={onSelect} />)}
      {groups.length === 0 ? (
        <EmptyState
          title={FILTER_EMPTY[filter].title}
          description={FILTER_EMPTY[filter].description}
          action={filter === "all" ? null : <Button type="button" variant="outline" size="sm" onClick={onShowAll}>Show everything</Button>}
        />
      ) : null}
      {doneForYou.length > 0 ? (
        <InboxGroup id="command-inbox-done-for-you" title="Done for you today" items={doneForYou} todayKey={todayKey} selectedId={selectedId} onSelect={onSelect} folded />
      ) : null}
      {reference.length > 0 ? (
        <InboxGroup id="command-inbox-reference" title="Updates and reference" items={reference} todayKey={todayKey} selectedId={selectedId} onSelect={onSelect} folded />
      ) : null}
    </div>
  );
}

export function EventCommandInbox({ inbox, onRefresh, onPageChange, loadFailed, lead }: {
  inbox: PrismPmcmCommandInbox | null;
  lead?: ReactNode;
  onRefresh: () => void;
  onPageChange: (page: number) => void;
  loadFailed: boolean;
}) {
  const triage = useMemo(() => selectCommandInboxTriage(inbox?.items ?? []), [inbox]);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const todayKey = manilaDateKey();
  const actionable = [...triage.urgent, ...triage.needsAction];
  const money = actionable.filter((item) => item.kind === "billing");
  const suggestions = actionable.filter((item) => item.kind === "suggestion");
  const selected = inbox?.items.find((item) => item.id === selectedId) ?? null;
  const select = (item: PrismCommandInboxItem) => setSelectedId(item.id);
  const groups = inboxGroups(filter, { urgent: triage.urgent, money, actionable, suggestions }, todayKey);
  const doneForYou = filter === "all" ? triage.reference.filter((item) => item.kind === "done_for_you") : [];
  const list = { groups, reference: filter === "all" ? triage.reference.filter((item) => item.kind !== "done_for_you") : [], todayKey, selectedId, onSelect: select, filter, onShowAll: () => setFilter("all") };

  return (
    <BesideDetailsPanel open={selected !== null} className="space-y-4">
      {lead}
      <InboxToolbar
        inbox={inbox}
        loadFailed={loadFailed}
        filter={filter}
        counts={inbox ? { all: actionable.length, suggestions: suggestions.length, blockers: triage.urgent.length, money: money.length } : {}}
        onFilter={setFilter}
        onRefresh={onRefresh}
      />
      {loadFailed && inbox ? (
        <p role="alert" className="rounded-lg bg-attention-soft p-3 text-sm text-attention">
          The latest refresh failed. These are the last loaded updates. Refresh again before making a time-sensitive decision.
        </p>
      ) : null}
      <InboxBody inbox={inbox} loadFailed={loadFailed} empty={triage.counts.total === 0} list={list} doneForYou={doneForYou} onRefresh={onRefresh} />
      <InboxPager inbox={inbox} onPageChange={onPageChange} />
      <InboxItemPanel item={selected} todayKey={todayKey} onClose={() => setSelectedId(null)} onDecided={onRefresh} />
    </BesideDetailsPanel>
  );
}
