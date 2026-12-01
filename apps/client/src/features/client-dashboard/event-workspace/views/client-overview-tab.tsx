"use client";

import Link from "next/link";
import { ArrowRight, Banknote, Bell, Check, CircleCheck, ClipboardPen, FileText, Hammer, Map, MessageSquareText, Truck, Wallet, type LucideIcon } from "lucide-react";
import { derivePrismLifecycleStage, type PrismBillingStatement, type PrismBriefing, type PrismClientOcularVisit, type PrismDocument, type PrismEvent, type PrismFloorPlanDraft, type PrismPaymentMilestone } from "@prism/types";
import { EventCover } from "@prism/ui/event-cards";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { OverlayIcon, type OverlayTone } from "@prism/ui/overlay";
import { Button } from "@prism/ui/components/button";
import { cn } from "@/app/components/ui/utils";
import { computeEventProgress, type ProgressMilestone } from "@/features/event-progress";
import type { DetailTab } from "../../workspace/shared";
import { dashboardHref, useClientWorkspace } from "../../workspace/shared";
import type { ClientDashboardAction } from "../../workspace/model/client-dashboard-view-rules";
import { orderNeedsYou } from "../../shared/client-action-lists";
import { clientChangeDeadline } from "../../shared/client-change-deadline";
import { clientEventDaysToGo } from "../../shared/client-event-hero";
import { money } from "../../shared/tab-ui";
import { clientJourney, ocularVisitLine, paymentTotals, sinceLastVisitItems, type JourneyStep, type SinceLastVisitItem } from "../model/client-overview-glance";
import { useClientStageReached } from "../view-models/use-client-stage-reached";
import { comingUpForEvent } from "../../events/views/client-event-cards";
import { useEventCoverUrl } from "../../events/view-models/use-event-cover-url";
import { useClientNewFileCount } from "../../files";
import { useClientUnreadMessages } from "../../messages/view-models/use-client-unread-messages";
import { useClientUnreadNotices } from "../../notifications/view-models/use-client-unread-notices";
import { OverviewComingUp, OverviewStageBanner, type ComingUpLine } from "./sections/client-overview-sections";

/** How many dated steps the overview lists. */
const COMING_UP_LIMIT = 4;
/** What else needs the client, shown before "See all". */
const TODO_SHOWN = 4;

const SINCE_LOOK: Record<SinceLastVisitItem["id"], { icon: LucideIcon; href: (eventId: string) => string }> = {
  messages: { icon: MessageSquareText, href: (eventId) => dashboardHref("messages", eventId) },
  files: { icon: FileText, href: (eventId) => dashboardHref("files", eventId) },
  notices: { icon: Bell, href: () => dashboardHref("notifications") },
};

/** The event: its cover, date, name and where, how far away it is, and what is new since the last visit. */
function EventHeader({ event, briefing, coverUrl, since }: { event: PrismEvent; briefing?: PrismBriefing; coverUrl?: string; since: SinceLastVisitItem[] }) {
  const days = clientEventDaysToGo(event, manilaDateKey());
  const date = new Date(`${event.eventDate.slice(0, 10)}T00:00:00+08:00`);
  const venue = briefing?.venue || event.venue || "Venue to be confirmed";
  return (
    <header>
      <div className="h-28 overflow-hidden rounded-2xl max-sm:h-24"><EventCover eventType={event.eventType} imageUrl={coverUrl} className="h-full" /></div>
      <div className="flex items-start gap-4 px-5 max-sm:px-1">
        <span className="relative z-10 -mt-8 grid size-16 shrink-0 place-items-center rounded-2xl bg-card text-center shadow-md ring-1 ring-black/5 max-sm:size-14">
          <span className="leading-none">
            <span className="block text-[11px] font-bold text-primary">{date.toLocaleString("en-US", { month: "short", timeZone: "Asia/Manila" }).toUpperCase()}</span>
            <span className="mt-0.5 block font-heading text-2xl font-bold text-foreground">{date.toLocaleString("en-US", { day: "numeric", timeZone: "Asia/Manila" })}</span>
          </span>
        </span>
        <div className="min-w-0 flex-1 pt-3">
          <h1 className="truncate font-heading text-2xl font-bold tracking-tight text-foreground max-sm:text-xl">{event.eventName}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{[formatPortalDate(event.eventDate), venue, briefing?.guestCount ? `${briefing.guestCount} guests` : null].filter(Boolean).join(" · ")}</p>
          {since.length ? (
            <nav aria-label="Since your last visit" className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {since.map((item) => {
                const { icon: Icon, href } = SINCE_LOOK[item.id];
                return <Link key={item.id} href={href(event.id)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Icon aria-hidden className="size-3.5" />{item.text}</Link>;
              })}
            </nav>
          ) : null}
        </div>
        {days !== null && days >= 0 ? (
          <div className="shrink-0 pt-3 text-right max-sm:hidden">
            <p className="font-heading text-2xl font-bold leading-none text-foreground">{days === 0 ? "Today" : `${days} ${days === 1 ? "day" : "days"}`}</p>
            <p className="mt-1 text-xs text-muted-foreground">{days === 0 ? "event day" : "to go"}</p>
          </div>
        ) : null}
      </div>
    </header>
  );
}

/** The client's seven steps as a stepper; phones show the bars and the current step. */
function Journey({ steps }: { steps: JourneyStep[] }) {
  const current = steps.find((step) => step.state === "current");
  const next = steps[steps.findIndex((step) => step.state === "current") + 1];
  return (
    <section aria-label="Your journey" className="rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4">
      <ol className="grid grid-cols-7 max-sm:hidden">
        {steps.map((step, index) => (
          <li key={step.id} aria-current={step.state === "current" ? "step" : undefined} className="relative grid justify-items-center gap-1.5 px-1 text-center">
            {index > 0 ? <span aria-hidden className={cn("absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2", step.state === "next" ? "bg-border" : "bg-success")} /> : null}
            <span className={cn(
              "relative z-10 grid size-8 place-items-center rounded-full border-[3px] border-card",
              step.state === "done" ? "bg-success text-white" : step.state === "current" ? "bg-primary text-primary-foreground shadow-[0_0_0_4px_var(--primary-soft)]" : "bg-muted text-muted-foreground",
            )}>
              {step.state === "done" ? <Check aria-hidden className="size-4" /> : <span className="text-xs font-bold">{index + 1}</span>}
            </span>
            <span className={cn("text-xs font-semibold", step.state === "current" ? "text-primary" : step.state === "next" ? "text-muted-foreground" : "text-foreground")}>{step.label}</span>
            <span className="text-[11px] text-muted-foreground">{step.note ?? " "}</span>
          </li>
        ))}
      </ol>
      <div className="sm:hidden">
        <div aria-hidden className="flex gap-1">{steps.map((step) => <span key={step.id} className={cn("h-1.5 flex-1 rounded-full", step.state === "done" ? "bg-success" : step.state === "current" ? "bg-primary" : "bg-muted")} />)}</div>
        <p className="mt-2 flex justify-between gap-3 text-xs"><span className="font-semibold text-primary">{current?.label}</span>{next ? <span className="text-muted-foreground">Next: {next.label}{next.note ? ` · ${next.note}` : ""}</span> : null}</p>
      </div>
    </section>
  );
}

/** The one thing to do next, or that nothing is waiting on the client. */
function NextStep({ action, onAction }: { action?: ClientDashboardAction; onAction: (action: ClientDashboardAction) => void }) {
  if (!action) {
    return (
      <section className="flex items-center gap-4 rounded-2xl border border-border bg-card px-5 py-4">
        <OverlayIcon icon={CircleCheck} tone="success" />
        <div><h2 className="text-base font-semibold text-foreground">Nothing needs you right now</h2><p className="text-sm text-muted-foreground">PMCM will tell you when something does.</p></div>
      </section>
    );
  }
  const Icon = action.icon;
  return (
    <section aria-labelledby="overview-next-step" className="flex flex-wrap items-center gap-4 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary-soft to-card px-5 py-5 max-sm:px-4">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-card text-primary shadow-sm"><Icon className="size-6" /></span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-xs font-semibold text-primary">Your next step{action.dueAt ? ` · due ${formatPortalDate(action.dueAt)}` : ""}</p>
        <h2 id="overview-next-step" className="font-heading text-xl font-bold text-foreground">{action.title}</h2>
        {action.description ? <p className="text-sm text-muted-foreground">{action.description}</p> : null}
      </div>
      <Button type="button" className="shrink-0 max-sm:w-full" onClick={() => onAction(action)}>{action.ctaLabel}<ArrowRight aria-hidden className="size-4" /></Button>
    </section>
  );
}

const MILESTONE_LOOK: Partial<Record<ProgressMilestone["kind"], LucideIcon>> = { floorplan: Map, suppliers: Truck, payment: Wallet };
const MILESTONE_TONE: Record<ProgressMilestone["state"], OverlayTone> = { done: "success", late: "danger", next: "warning", upcoming: "neutral" };

function Row({ icon, tone, title, detail, detailTone, trailing }: { icon: LucideIcon; tone: OverlayTone; title: string; detail?: string; detailTone?: string; trailing?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
      <OverlayIcon icon={icon} tone={tone} className="size-9 rounded-lg [&>svg]:size-4" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        {detail ? <p className={cn("truncate text-xs", detailTone ?? "text-muted-foreground")}>{detail}</p> : null}
      </div>
      {trailing}
    </li>
  );
}

/**
 * What is left for this event: the rest of what needs the client, then the planning milestones (floor plan,
 * suppliers, balance) with where each stands, and the last day to ask for changes.
 */
function BeforeTheEvent({ event, todos, milestones, onAction, after, inPlanning }: {
  event: PrismEvent;
  todos: ClientDashboardAction[];
  milestones: ProgressMilestone[];
  onAction: (action: ClientDashboardAction) => void;
  after: boolean;
  inPlanning: boolean;
}) {
  const cutoff = clientChangeDeadline(event, manilaDateKey());
  const shown = todos.slice(0, TODO_SHOWN);
  // Floor plan, suppliers and the balance belong to planning; before the conforme they are not the client's yet.
  const planning = inPlanning ? milestones.filter((milestone) => MILESTONE_LOOK[milestone.kind]) : [];
  if (shown.length === 0 && planning.length === 0 && cutoff?.kind !== "open") return null;
  return (
    <section aria-labelledby="overview-before" className="rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4">
      <div className="flex items-baseline gap-3">
        <h2 id="overview-before" className="text-base font-semibold text-foreground">{after ? "Still to do" : "Before the event"}</h2>
        {todos.length ? <span className="text-xs text-muted-foreground">{todos.length} left for you</span> : null}
        <Link href={dashboardHref("actions", event.id)} className="ml-auto text-xs font-medium text-primary hover:underline">See all</Link>
      </div>
      <ul className="mt-2">
        {shown.map((action) => (
          <Row key={action.id} icon={action.icon} tone={action.blocking ? "danger" : "warning"} title={action.title} detail={action.dueAt ? `Due ${formatPortalDate(action.dueAt)}` : action.description || undefined} detailTone={action.blocking ? "font-semibold text-danger" : undefined}
            trailing={<Button type="button" size="sm" variant="outline" onClick={() => onAction(action)}>{action.ctaLabel}</Button>} />
        ))}
        {after ? null : planning.map((milestone) => (
          <Row key={milestone.kind} icon={MILESTONE_LOOK[milestone.kind] ?? Check} tone={MILESTONE_TONE[milestone.state]} title={milestone.title}
            detail={milestone.detail ?? (milestone.date ? `${milestone.state === "done" ? "" : "Due "}${formatPortalDate(milestone.date)}` : undefined)}
            detailTone={milestone.state === "late" ? "font-semibold text-danger" : undefined}
            trailing={milestone.state === "done" ? <CircleCheck aria-label="Done" className="size-5 text-success" /> : null} />
        ))}
        {cutoff?.kind === "open" ? (
          <Row icon={ClipboardPen} tone="neutral" title={`Change requests close ${formatPortalDate(cutoff.deadlineAt)}`} detail="Ask for changes before then"
            trailing={<Link href={dashboardHref("changes", event.id)} className="text-xs font-semibold text-primary hover:underline">Request a change</Link>} />
        ) : null}
      </ul>
    </section>
  );
}

/** What the client has paid on this event and what is due next. */
function PaymentsCard({ event, payments }: { event: PrismEvent; payments: PrismPaymentMilestone[] }) {
  const { billed, paid } = paymentTotals(payments);
  if (billed <= 0) return null;
  const next = payments.filter((payment) => !payment.supersededAt && payment.remainingBalance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return (
    <section aria-labelledby="overview-payments" className="rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4">
      <div className="flex items-center gap-3">
        <OverlayIcon icon={Banknote} tone="success" className="size-9 rounded-lg [&>svg]:size-4" />
        <h2 id="overview-payments" className="text-base font-semibold text-foreground">Payments</h2>
        <Link href={dashboardHref("billing", event.id)} className="ml-auto text-xs font-medium text-primary hover:underline">Billing</Link>
      </div>
      <p className="mt-3 font-heading text-2xl font-bold tabular-nums text-foreground">{money.format(paid)} <span className="text-sm font-normal text-muted-foreground">of {money.format(billed)} paid</span></p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, (paid / billed) * 100)}%` }} /></div>
      <p className="mt-2 text-xs text-muted-foreground">{next ? `${next.label} ${money.format(next.remainingBalance)} due ${formatPortalDate(next.dueDate)}` : "Paid in full"}</p>
    </section>
  );
}

/** What PMCM is handling for the client right now, so waiting does not feel like nothing is happening. */
function WithPmcm({ actions }: { actions: ClientDashboardAction[] }) {
  if (actions.length === 0) return null;
  return (
    <section aria-labelledby="overview-with-pmcm" className="rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4">
      <div className="flex items-center gap-3">
        <OverlayIcon icon={Hammer} tone="info" className="size-9 rounded-lg [&>svg]:size-4" />
        <h2 id="overview-with-pmcm" className="text-base font-semibold text-foreground">PMCM is working on</h2>
      </div>
      <ul className="mt-3 grid gap-2 text-sm">
        {actions.slice(0, 4).map((action) => <li key={action.id} className="flex items-start gap-2"><span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-info" /><span className="min-w-0">{action.title}</span></li>)}
      </ul>
    </section>
  );
}

/**
 * One event for the client: the event and what is new, the seven steps of their journey, the one next step, what is
 * left before the event, then payments, what PMCM is working on and what is dated next. It replaces the dark banner,
 * the first-steps row, four fact cards and the separate Planning page.
 */
export function ClientOverviewTab({
  selectedEvent,
  briefing,
  payments,
  documents,
  ocularVisit = null,
  afterLead,
}: {
  /** Shown straight after the next step, such as the form to ask for a site visit. */
  afterLead?: React.ReactNode;
  selectedEvent: PrismEvent;
  briefing?: PrismBriefing;
  payments: PrismPaymentMilestone[];
  billing?: PrismBillingStatement;
  documents: PrismDocument[];
  officialDraft?: PrismFloorPlanDraft;
  preferenceDraftCount: number;
  /** A requested or scheduled venue visit is a Coming up line. */
  ocularVisit?: PrismClientOcularVisit | null;
  onOpenOfficialFloorplan?: () => void;
  setTab: (tab: DetailTab) => void;
}) {
  const { actionCenter, clientActions, runClientAction, session, state } = useClientWorkspace();
  const todayKey = manilaDateKey();
  const owed = orderNeedsYou(clientActions.filter((action) => action.stage === "needs_client"));
  const [nextAction, ...todos] = owed;
  const coverUrl = useEventCoverUrl(selectedEvent.id, selectedEvent.coverObjectId);
  const lifecycle = derivePrismLifecycleStage(selectedEvent);
  const stage = useClientStageReached(session?.id, selectedEvent.id, lifecycle);
  const unreadMessages = useClientUnreadMessages({ eventId: selectedEvent.id });
  const unreadNotices = useClientUnreadNotices();
  const newFiles = useClientNewFileCount(session?.id, selectedEvent.id, documents);
  const milestones = state ? computeEventProgress(selectedEvent, state, todayKey).milestones : [];
  const dateOf = (kind: ProgressMilestone["kind"]) => {
    const milestone = milestones.find((item) => item.kind === kind);
    return milestone?.state === "done" ? milestone.date : null;
  };
  const journey = clientJourney({
    event: selectedEvent,
    hasBriefing: Boolean(briefing),
    briefingAt: briefing?.submittedAt,
    proposalAt: dateOf("proposal"),
    conformeAt: dateOf("conforme"),
    leftForYou: owed.length,
  });
  const visit = ocularVisitLine(ocularVisit);
  const cutoff = clientChangeDeadline(selectedEvent, todayKey);
  const dated: ComingUpLine[] = [
    ...(visit ? [{ id: "ocular-visit", ...visit }] : []),
    ...comingUpForEvent(selectedEvent, actionCenter?.items ?? [], COMING_UP_LIMIT).map((item) => ({ id: item.id, label: item.label, at: item.dueAt ?? null, href: item.href })),
    ...(cutoff?.kind === "open" ? [{ id: "change-cutoff", label: "Change requests close", at: cutoff.deadlineAt, href: dashboardHref("changes", selectedEvent.id), allDay: true }] : []),
  ];
  // The event day always closes the list, so it is never empty.
  const comingUp = dated
    .sort((a, b) => (a.at ?? "9999").localeCompare(b.at ?? "9999"))
    .slice(0, COMING_UP_LIMIT - 1)
    .concat({ id: "event-day", label: "Event day", at: selectedEvent.eventDate, allDay: true });

  return (
    <div className="space-y-4">
      <OverviewStageBanner message={stage.message} onDismiss={stage.dismiss} />
      <EventHeader event={selectedEvent} briefing={briefing} coverUrl={coverUrl} since={sinceLastVisitItems({ unreadMessages, newFiles, unreadNotices })} />
      <Journey steps={journey} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <NextStep action={nextAction} onAction={runClientAction} />
          {afterLead}
          <BeforeTheEvent event={selectedEvent} todos={todos} milestones={milestones} onAction={runClientAction} after={lifecycle === "closure_archive"} inPlanning={lifecycle === "planning" || lifecycle === "event_day"} />
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <PaymentsCard event={selectedEvent} payments={payments} />
          <WithPmcm actions={clientActions.filter((action) => action.stage === "with_pmcm")} />
          <OverviewComingUp lines={comingUp} />
        </div>
      </div>
    </div>
  );
}
