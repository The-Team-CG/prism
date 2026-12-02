"use client";

import Link from "next/link";
import { ArrowRight, Bell, Check, CircleCheck, ClipboardPen, FileText, Hammer, Map, MessageSquareText, Truck, Wallet, type LucideIcon } from "lucide-react";
import { derivePrismLifecycleStage, type PrismBillingStatement, type PrismBriefing, type PrismClientOcularVisit, type PrismDocument, type PrismEvent, type PrismFloorPlanDraft, type PrismPaymentMilestone } from "@prism/types";
import { ChecklistRow, EventPageCard, EventPageHeader, JourneyTrack, PaymentProgressCard, nextPaymentLine } from "@prism/ui/event-page";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { OverlayIcon, type OverlayTone } from "@prism/ui/overlay";
import { Button } from "@prism/ui/components/button";
import { computeEventProgress, type ProgressMilestone } from "@/features/event-progress";
import type { DetailTab } from "../../workspace/shared";
import { dashboardHref, useClientWorkspace } from "../../workspace/shared";
import type { ClientDashboardAction } from "../../workspace/model/client-dashboard-view-rules";
import { orderNeedsYou } from "../../shared/client-action-lists";
import { clientChangeDeadline } from "../../shared/client-change-deadline";
import { clientEventDaysToGo } from "../../shared/client-event-hero";
import { latestIssuedProposal } from "../../proposal/model/proposal-review-rules";
import { clientJourney, ocularVisitLine, paymentTotals, sinceLastVisitItems, type SinceLastVisitItem } from "../model/client-overview-glance";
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
  const venue = briefing?.venue || event.venue || "Venue to be confirmed";
  return (
    <EventPageHeader
      eventName={event.eventName}
      eventDate={event.eventDate}
      eventType={event.eventType}
      coverUrl={coverUrl}
      facts={[formatPortalDate(event.eventDate), venue, briefing?.guestCount ? `${briefing.guestCount} guests` : null].filter(Boolean).join(" · ")}
      extra={since.length ? since.map((item) => {
        const { icon: Icon, href } = SINCE_LOOK[item.id];
        return <Link key={item.id} href={href(event.id)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Icon aria-hidden className="size-3.5" />{item.text}</Link>;
      }) : undefined}
      figure={days !== null && days >= 0 ? { value: days === 0 ? "Today" : `${days} ${days === 1 ? "day" : "days"}`, label: days === 0 ? "event day" : "to go" } : undefined}
    />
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
    <EventPageCard
      id="overview-before"
      title={after ? "Still to do" : "Before the event"}
      aside={todos.length ? `${todos.length} left for you` : undefined}
      action={<Link href={dashboardHref("actions", event.id)} className="text-xs font-medium text-primary hover:underline">See all</Link>}
    >
      <ul>
        {shown.map((action) => (
          <ChecklistRow key={action.id} icon={action.icon} tone={action.blocking ? "danger" : "warning"} title={action.title} detail={action.dueAt ? `Due ${formatPortalDate(action.dueAt)}` : action.description || undefined} detailTone={action.blocking ? "danger" : undefined}
            trailing={<Button type="button" size="sm" variant="outline" onClick={() => onAction(action)}>{action.ctaLabel}</Button>} />
        ))}
        {after ? null : planning.map((milestone) => (
          <ChecklistRow key={milestone.kind} icon={MILESTONE_LOOK[milestone.kind] ?? Check} tone={MILESTONE_TONE[milestone.state]} title={milestone.title}
            detail={milestone.detail ?? (milestone.date ? `${milestone.state === "done" ? "" : "Due "}${formatPortalDate(milestone.date)}` : undefined)}
            detailTone={milestone.state === "late" ? "danger" : undefined}
            trailing={milestone.state === "done" ? <CircleCheck aria-label="Done" className="size-5 text-success" /> : null} />
        ))}
        {cutoff?.kind === "open" ? (
          <ChecklistRow icon={ClipboardPen} tone="neutral" title={`Change requests close ${formatPortalDate(cutoff.deadlineAt)}`} detail="Ask for changes before then"
            trailing={<Link href={dashboardHref("changes", event.id)} className="text-xs font-semibold text-primary hover:underline">Request a change</Link>} />
        ) : null}
      </ul>
    </EventPageCard>
  );
}

/** What the client has paid on this event and what is due next. */
function PaymentsCard({ event, payments }: { event: PrismEvent; payments: PrismPaymentMilestone[] }) {
  const { billed, paid } = paymentTotals(payments);
  const next = payments.filter((payment) => !payment.supersededAt && payment.remainingBalance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return <PaymentProgressCard paid={paid} total={billed} nextLine={nextPaymentLine(next)} action={<Link href={dashboardHref("billing", event.id)} className="text-xs font-medium text-primary hover:underline">Billing</Link>} />;
}

/** What PMCM is handling for the client right now, so waiting does not feel like nothing is happening. */
function WithPmcm({ actions }: { actions: ClientDashboardAction[] }) {
  if (actions.length === 0) return null;
  return (
    <EventPageCard id="overview-with-pmcm" title="PMCM is working on" icon={Hammer} iconTone="info">
      <ul className="grid gap-2 text-sm">
        {actions.slice(0, 4).map((action) => <li key={action.id} className="flex items-start gap-2"><span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-info" /><span className="min-w-0">{action.title}</span></li>)}
      </ul>
    </EventPageCard>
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
    proposalWaiting: Boolean(latestIssuedProposal(documents.filter((document) => document.eventId === selectedEvent.id))),
    planning: {
      done: milestones.filter((milestone) => MILESTONE_LOOK[milestone.kind] && milestone.state === "done").length,
      total: milestones.filter((milestone) => MILESTONE_LOOK[milestone.kind]).length,
    },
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
      <JourneyTrack steps={journey} label="Your journey" />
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
