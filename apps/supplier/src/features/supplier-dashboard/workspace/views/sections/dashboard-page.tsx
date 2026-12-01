"use client";

import Link from "next/link";
import { Archive, CalendarCheck, RefreshCcw, CalendarClock, ClipboardCheck, FileSignature, Radio, ReceiptText, Send, Truck, Wallet, type LucideIcon } from "lucide-react";
import { daysUntil, formatPortalDate, formatPortalDateTime, formatPortalTime, manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import type { PrismSupplierPayableMilestone, PrismSupplierQuote, PrismSupplierReadinessItem, PrismSupplierReadinessBoard, PrismSupplierWorkflowWorkspace } from "@prism/types";
import { addDays } from "@prism/ui/calendar-views";
import { formatMoney, readinessConcernLabel } from "../../model/supplier-workspace-rules";
import { groupSupplierNextSteps, splitSupplierNextSteps, supplierNextStep, supplierRowStatus, supplierStepGroupTitle, supplierTodaySummary, supplierWorkHref, type SupplierStepKind } from "../../model/supplier-next-step";
import { buildSupplierCalendarItems, type SupplierCalendarItem } from "../../model/supplier-calendar-items";
import { supplierBookingPageHref, supplierSectionHref, type SupplierWorkspace } from "../../model/supplier-workspace-types";
import { Button } from "@prism/ui/components/button";
import { DateTile } from "@prism/ui/overlay";
import { PrismEmptyLine } from "@prism/ui/page-blocks";
import { PrismListCluster, PrismListRow, PrismListSection } from "@prism/ui/action-list";
import { SupplierTwoStepSuggestion } from "../../../account";

const STEP_ICON: Record<SupplierStepKind, LucideIcon> = {
  quote: ReceiptText,
  "quote-submitted": Send,
  closed: Archive,
  arrival: Truck,
  confirm: CalendarCheck,
  "awaiting-conforme": CalendarClock,
  complete: Archive,
  "contract-fix": FileSignature,
  contract: FileSignature,
  schedule: CalendarClock,
  readiness: ClipboardCheck,
  "contract-review": FileSignature,
  updates: Radio,
};

/** The date that matters for this step: the quote deadline while bidding, then arrival or the event day. */
function nextStepWhen(item: PrismSupplierReadinessItem) {
  const eventDay = item.eventDate ? `Event ${formatPortalDate(item.eventDate)}` : null;
  if (item.quoteStatus !== "selected") return [`Quote due ${formatPortalDate(item.dueAt, "—")}`, eventDay].filter(Boolean).join(" · ");
  if (item.schedule) return `Arrive ${formatPortalDateTime(item.schedule.ingressAt)}`;
  return eventDay ?? "Schedule not set yet";
}

/**
 * One piece of work as the shared row the client home and the PMCM Inbox use: the step, its booking, when it is due
 * and what opening it does. Work waiting on PMCM stays grey: its dates are not the supplier's to chase.
 */
function WorkRow({ item, hasQuote, waiting = false }: { item: PrismSupplierReadinessItem; hasQuote: boolean; waiting?: boolean }) {
  const next = supplierNextStep(item, hasQuote);
  const status = supplierRowStatus(item);
  const concern = item.concerns[0];
  const tone = waiting ? "neutral" : concern && status?.tone !== "urgent" ? "attention" : status?.tone ?? "neutral";
  return (
    <PrismListRow
      icon={STEP_ICON[next.kind]}
      tone={tone}
      title={next.title}
      meta={[item.eventName ?? "Assigned event", item.category, concern ? `${readinessConcernLabel(concern.kind)}: ${concern.message}` : null].filter(Boolean).join(" · ")}
      metaTitle={next.detail}
      status={status?.label}
      statusTone={waiting ? "neutral" : status?.tone}
      statusTitle={nextStepWhen(item)}
      action={next.action}
      href={supplierWorkHref(item)}
      link={Link}
    />
  );
}

/** Several bookings at the same step, as one row that opens to list them. */
function WorkGroup({ title, items, hasQuote }: { title: string; items: PrismSupplierReadinessItem[]; hasQuote: (item: PrismSupplierReadinessItem) => boolean }) {
  const [first] = items;
  const late = items.some((item) => supplierRowStatus(item)?.tone === "urgent");
  return (
    <PrismListCluster
      icon={STEP_ICON[supplierNextStep(first, hasQuote(first)).kind]}
      tone={late ? "urgent" : "attention"}
      title={supplierStepGroupTitle(title, items.length)}
      meta={items.map((item) => item.eventName ?? "Assigned event").filter((name, index, names) => names.indexOf(name) === index).join(" · ")}
    >
      {items.map((item) => <WorkRow key={item.id} item={item} hasQuote={hasQuote(item)} />)}
    </PrismListCluster>
  );
}

/**
 * Refresh on the page, as PMCM's Inbox and the coordinator's Now have it. A phone's top bar keeps to search, messages
 * and notifications; from a tablet up the top bar has its own Refresh, so this one is the phone's.
 */
function TodayRefresh({ refreshing, onRefresh, className }: { refreshing: boolean; onRefresh: () => void; className?: string }) {
  return (
    <Button type="button" variant="ghost" size="sm" disabled={refreshing} onClick={onRefresh} className={className}>
      <RefreshCcw aria-hidden="true" className={refreshing ? "animate-spin" : undefined} />
      {refreshing ? "Refreshing…" : "Refresh"}
    </Button>
  );
}

/** Every booking whose event is today, by arrival time, with where to go. */
function onTodayItems(items: PrismSupplierReadinessItem[], todayKey: string) {
  return items
    .filter((item) => item.quoteStatus === "selected" && item.eventDate && manilaCalendarKey(item.eventDate) === todayKey)
    .sort((a, b) => (a.schedule?.ingressAt ?? "9").localeCompare(b.schedule?.ingressAt ?? "9"));
}

/** Today's events as call times: arrive when, at which event and where, and one way to report onsite status. */
function OnToday({ items }: { items: PrismSupplierReadinessItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Your events today" className="flex flex-wrap items-center gap-4 rounded-2xl bg-ink px-5 py-4 text-ink-foreground max-sm:flex-col max-sm:items-stretch">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-foreground/10 text-[#ffb3d1] max-sm:hidden"><Radio className="size-5" /></span>
      <div className="grid min-w-0 flex-1 gap-2">
        <p className="font-semibold">{items.length === 1 ? "1 event today" : `${items.length} events today`}</p>
        <ul className="flex flex-wrap gap-2 max-sm:grid">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={supplierBookingPageHref(item.requestId)} className="grid min-w-44 max-w-72 gap-0.5 rounded-xl max-sm:max-w-none bg-ink-foreground/10 px-3 py-2 hover:bg-ink-foreground/15">
                <span className="text-xs text-ink-foreground/70">{item.schedule ? `Arrive ${formatPortalTime(item.schedule.ingressAt)}` : "Arrival time not set"}</span>
                <span className="truncate text-sm font-semibold">{item.eventName ?? "Assigned event"}</span>
                {item.schedule?.location ? <span className="truncate text-xs text-ink-foreground/70">{item.schedule.location}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <Button asChild variant="secondary"><Link href={supplierBookingPageHref(items[0].requestId)}>Update onsite status</Link></Button>
    </section>
  );
}

/** A payout PMCM is late on: the supplier's money, at the top of their list. */
function LatePayoutRow({ payable, eventName, todayKey }: { payable: PrismSupplierPayableMilestone; eventName: string; todayKey: string }) {
  const late = -(daysUntil(manilaCalendarKey(payable.dueDate!), todayKey) ?? 0);
  return (
    <PrismListRow
      icon={Wallet}
      tone="urgent"
      title="PMCM's payment is late"
      meta={`${eventName} · ${payable.label} ${formatMoney(payable.remainingBalance)}`}
      status={late === 1 ? "1 day late" : `${late} days late`}
      statusTone="urgent"
      action="Ask PMCM"
      href={supplierSectionHref("messages")}
      link={Link}
    />
  );
}

/** What is dated in the next seven days, one line per day: event days, arrivals, quote deadlines and payouts. */
function ThisWeek({ items }: { items: SupplierCalendarItem[] }) {
  const days = [...Map.groupBy(items, (item) => item.date).entries()].slice(0, WEEK_DAYS_SHOWN);
  return (
    <section aria-labelledby="supplier-this-week" className="grid min-w-0 content-start gap-3 rounded-2xl border border-border bg-card p-4">
      <h2 id="supplier-this-week" className="text-sm font-semibold text-foreground">This week</h2>
      {days.length === 0 ? <p className="text-sm text-muted-foreground">Nothing dated this week.</p> : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {days.map(([date, entries]) => (
            <li key={date}>
              <Link href={entries[0].href} className="flex min-w-0 items-center gap-3 rounded-lg hover:bg-muted/50">
                <DateTile date={date} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">{entries.length === 1 ? entries[0].title : `${entries.length} things`}</span>
                  <span className="block truncate text-xs text-muted-foreground">{entries.length === 1 ? [entries[0].eventName, entries[0].detail].filter(Boolean).join(" · ") : entries.map((entry) => entry.eventName && entry.kind === "event" ? entry.eventName : entry.title).filter((value, index, all) => all.indexOf(value) === index).join(" · ")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href={supplierSectionHref("calendar")} className="text-sm font-semibold text-primary hover:underline">Open calendar</Link>
    </section>
  );
}

const WEEK_DAYS_SHOWN = 5;

/**
 * Today: the supplier's events today as call times, then one to-do list (a payout PMCM is late on first, then each
 * step that is theirs), with what is dated this week beside it. What waits on PMCM folds into one line.
 */
export function DashboardPage({ readinessBoard, quoteByRequest, workspace, workflowWorkspace, supplierName, refreshing, onRefresh }: {
  readinessBoard: PrismSupplierReadinessBoard | null;
  quoteByRequest: Map<string, PrismSupplierQuote>;
  workspace: SupplierWorkspace;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  supplierName: string;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  if (!readinessBoard) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <p>We could not load your work.</p>
        <TodayRefresh refreshing={refreshing} onRefresh={onRefresh} />
      </div>
    );
  }
  const todayKey = manilaDateKey();
  const hasQuote = (item: PrismSupplierReadinessItem) => quoteByRequest.has(item.requestId);
  const steps = splitSupplierNextSteps(readinessBoard.items, hasQuote);
  const groups = groupSupplierNextSteps(steps.yourTurn, hasQuote);
  const eventNames = new Map(readinessBoard.items.map((item) => [item.eventId, item.eventName ?? "Assigned event"]));
  const latePayouts = (workflowWorkspace?.payables ?? [])
    .filter((payable) => payable.remainingBalance > 0 && payable.dueDate && (daysUntil(manilaCalendarKey(payable.dueDate), todayKey) ?? 0) < 0)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  const today = onTodayItems(readinessBoard.items, todayKey);
  const weekEnd = addDays(todayKey, 6);
  const week = buildSupplierCalendarItems(workspace, readinessBoard, workflowWorkspace, todayKey).filter((item) => item.date >= todayKey && item.date <= weekEnd);
  const todo = steps.yourTurn.length + latePayouts.length;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="font-heading text-2xl font-bold text-foreground">{greeting()}, {supplierName}</h2>
          <p className="text-sm text-muted-foreground">{[today.length ? `${today.length} ${today.length === 1 ? "event" : "events"} today` : null, supplierTodaySummary(todo, steps.waiting.length).replace(/\.$/, "")].filter(Boolean).join(" · ")}</p>
        </div>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          Updated {formatPortalDateTime(readinessBoard.generatedAt)}
          <TodayRefresh refreshing={refreshing} onRefresh={onRefresh} className="-my-1 md:hidden" />
        </p>
      </div>
      <SupplierTwoStepSuggestion />
      <OnToday items={today} />
      <div className="@container">
        <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="grid min-w-0 gap-5">
            <PrismListSection id="supplier-todo" title="To do" count={todo}>
              {latePayouts.map((payable) => <LatePayoutRow key={payable.id} payable={payable} eventName={eventNames.get(payable.eventId) ?? "Assigned event"} todayKey={todayKey} />)}
              {groups.map((group) => group.items.length === 1
                ? <WorkRow key={group.title} item={group.items[0]} hasQuote={hasQuote(group.items[0])} />
                : <WorkGroup key={group.title} title={group.title} items={group.items} hasQuote={hasQuote} />)}
              {todo === 0 ? <PrismEmptyLine>Nothing needs you right now. New work from PMCM appears here.</PrismEmptyLine> : null}
            </PrismListSection>
            {steps.waiting.length ? (
              <details className="group rounded-2xl border border-border bg-card">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm">
                  <span className="font-semibold text-foreground">With PMCM</span>
                  <span className="tabular-nums text-muted-foreground">{steps.waiting.length}</span>
                  <span className="ml-auto text-xs font-semibold text-primary group-open:hidden">Show</span>
                  <span className="ml-auto hidden text-xs font-semibold text-primary group-open:inline">Hide</span>
                </summary>
                <ul className="border-t border-border">{steps.waiting.map((item) => <WorkRow key={item.id} item={item} hasQuote={hasQuote(item)} waiting />)}</ul>
              </details>
            ) : null}
          </div>
          <ThisWeek items={week} />
        </div>
      </div>
    </div>
  );
}

function greeting(hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Manila" }).format(new Date()))) {
  if (hour < 12) return "Good morning";
  return hour < 18 ? "Good afternoon" : "Good evening";
}
