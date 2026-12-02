"use client";

import { useState, type ReactNode } from "react";
import {
  Archive, Check, ChevronRight, CircleCheck, CircleDot, ClipboardList, Copy, FilePen, FileSignature, Files, Hourglass, ListChecks, Map, MapPin,
  Package, PackageCheck, ReceiptText, ScanLine, Send, Star, ThumbsUp, Ticket, TriangleAlert, Truck, UsersRound, Wallet, type LucideIcon,
} from "lucide-react";
import {
  PRISM_LIFECYCLE_STAGES, PRISM_LIFECYCLE_STAGE_LABELS, derivePrismLifecycleStage, isPrismCloseOutOwed, prismCalendarDateKey, type PrismBriefing, type PrismEventStageChecklist, type PrismEvent,
  type PrismLifecycleStage, type PrismPaymentMilestone, type PrismStageChecklistItem, type PrismStageChecklistStatus,
} from "@prism/types";
import Link from "next/link";
import { AttentionList, eventCountdown } from "@prism/ui/event-cards";
import { ChecklistRow, EventPageCard, EventPageHeader, JourneyTrack, PaymentProgressCard, nextPaymentLine, type JourneyTrackStep } from "@prism/ui/event-page";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { OverlayIcon, type OverlayTone } from "@prism/ui/overlay";
import { RouteLink, cx, label } from "@/features/pmcm-kit";
import { clientActivityLine, type EventOverviewGlance } from "@/features/pmcm-overview";
import { EVENT_TAB_ROUTES, eventWorkspaceHref, type DetailTab } from "../../model/event-dashboard-routing";
import { attentionLines } from "../../model/event-card-groups";
import { OverviewComingUp } from "./event-overview-glance";

/** Where the overview's own visit controls sit, for the ocular-visit step. */
export const OCULAR_VISIT_ANCHOR = "overview-ocular-visit";

/** Event day starts tomorrow or has arrived, in Philippine calendar days. */
export function isEventDayClose(eventDate: string, now = new Date()): boolean {
  const day = eventDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const tomorrow = manilaDateKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  return day <= tomorrow;
}

function CloseOutPrompt({ eventId, onOpenTab }: { eventId: string; onOpenTab: (tab: DetailTab) => void }) {
  return (
    <section aria-labelledby="overview-close-out" className="flex flex-wrap items-center gap-3 rounded-2xl border border-attention/30 bg-attention-soft px-5 py-4 max-sm:px-4">
      <OverlayIcon icon={Archive} tone="warning" className="size-9 rounded-lg bg-card [&>svg]:size-4" />
      <div className="min-w-0 flex-1">
        <h2 id="overview-close-out" className="text-sm font-semibold text-foreground">The event date has passed</h2>
        <p className="text-xs text-muted-foreground">Record when it ended to start the close-out.</p>
      </div>
      <RouteLink href={eventWorkspaceHref(eventId, "closure")} onNavigate={() => onOpenTab("closure")} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90">
        Start close-out
      </RouteLink>
    </section>
  );
}

/** Lines shown before "Open in Inbox". */
const ALSO_WAITING_SHOWN = 5;

/** What else the Inbox has waiting on this event, such as a payment the client reported or a coordinator to confirm. */
function AlsoWaiting({ glance }: { glance?: EventOverviewGlance }) {
  const attention = glance?.attention;
  if (!attention || attention.top.length === 0) return null;
  const lines = attentionLines(attention.top, glance.todayKey).slice(0, ALSO_WAITING_SHOWN);
  return (
    <EventPageCard id="overview-also-waiting" title="Also waiting on you" aside={attention.total} action={<Link href="/dashboard" className="text-xs font-medium text-primary hover:underline">Open in Inbox</Link>}>
      <AttentionList lines={lines} more={attention.total - lines.length} link={Link} />
    </EventPageCard>
  );
}

function isDetailTab(value: string): value is DetailTab {
  return Object.hasOwn(EVENT_TAB_ROUTES, value);
}

const STEP_ICON: Record<string, LucideIcon> = {
  briefing: ClipboardList, "ocular-visit": MapPin, "supplier-quotes": Send, proposal: FilePen, "client-approval": ThumbsUp, "proposal-approved": ThumbsUp,
  "conforme-sent": FileSignature, "client-signature": Hourglass, downpayment: ReceiptText, billing: Wallet, suppliers: Truck, coordinators: UsersRound,
  floorplan: Map, "run-sheet": ListChecks, "guest-roster": Ticket, issues: TriangleAlert, tasks: ListChecks, "check-in": ScanLine,
  logistics: PackageCheck, documents: Package, feedback: Star, requested_files: Files,
};

const STEP_ACTION: Record<string, string> = {
  briefing: "Open briefing", "ocular-visit": "Schedule or waive", "supplier-quotes": "Request quotes", proposal: "Open proposal", "client-approval": "Open proposal",
  "conforme-sent": "Prepare conforme", "client-signature": "Open conforme", billing: "Open billing", suppliers: "Open suppliers", coordinators: "Assign team",
  floorplan: "Open floor plan", "run-sheet": "Build run sheet", "guest-roster": "Import guests", issues: "Open live desk", tasks: "Open tasks",
  logistics: "Record returns", documents: "Open deliverables", feedback: "Open feedback",
};

const STATUS_TONE: Record<PrismStageChecklistStatus, OverlayTone> = { done: "success", todo: "warning", late: "danger", waiting: "info", later: "neutral" };

/** What moves the event to its next stage, said under its checklist. */
const MOVES_ON: Record<PrismLifecycleStage, ReactNode> = {
  inquiry: <>Moves on when you <b className="text-foreground">accept the inquiry</b>.</>,
  briefing_proposal: <>Moves on when the client <b className="text-foreground">approves the proposal</b>.</>,
  conforme: <>Moves on when the client <b className="text-foreground">signs</b>: the full portal opens.</>,
  planning: <>Moves on <b className="text-foreground">on the event day</b>: the live desk opens.</>,
  event_day: <>Moves on when you <b className="text-foreground">record the actual end</b>.</>,
  closure_archive: <>Archive opens when <b className="text-foreground">every gate passes</b>.</>,
};

const CHECKLIST_TITLE: Record<PrismLifecycleStage, string> = {
  inquiry: "Before you decide",
  briefing_proposal: "To get the proposal approved",
  conforme: "To get the conforme signed",
  planning: "Before onsite",
  event_day: "Right now",
  closure_archive: "To archive",
};

const shortDay = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Manila" }) : undefined);

/** Under each stage on the track: when it finished, how far the current one is, or when it starts. */
/** The six lifecycle stages as track steps: finished, the current one, and the rest, each with its note. */
function lifecycleSteps(stage: PrismLifecycleStage, notes: Partial<Record<PrismLifecycleStage, string>>, progress?: number): JourneyTrackStep[] {
  const current = PRISM_LIFECYCLE_STAGES.indexOf(stage);
  return PRISM_LIFECYCLE_STAGES.map((step, index) => ({ id: step, label: PRISM_LIFECYCLE_STAGE_LABELS[step], state: index < current ? "done" : index === current ? "current" : "next", note: notes[step], ...(index === current && progress !== undefined ? { progress } : {}) }));
}

/** How much of the current stage's checklist is done, for its bar on the track. */
function stageProgress(stageChecklist: PrismEventStageChecklist | null): number | undefined {
  const items = stageChecklist?.checklist ?? [];
  return items.length ? items.filter((item) => item.status === "done").length / items.length : undefined;
}

/** "3 of 5 done" (or gates, at close-out) for a stage's checklist; nothing while it is empty. */
function checklistProgress(stage: PrismLifecycleStage, checklist: PrismStageChecklistItem[]): string | undefined {
  if (!checklist.length) return undefined;
  const done = checklist.filter((item) => item.status === "done").length;
  return `${done} of ${checklist.length} ${stage === "closure_archive" ? "gates" : "done"}`;
}

/** The dated milestones under the finished stages: accepted, approved, signed, and the event day. */
function trackNotes(track: PrismEventStageChecklist["track"] | undefined, eventDate: string): Partial<Record<PrismLifecycleStage, string>> {
  const accepted = shortDay(track?.acceptedAt);
  const approved = shortDay(track?.proposalApprovedAt);
  const signed = shortDay(track?.conformeSignedAt);
  const ended = shortDay(track?.endedAt);
  return {
    inquiry: accepted ? `Accepted ${accepted}` : undefined,
    briefing_proposal: approved ? `Approved ${approved}` : undefined,
    conforme: signed ? `Signed ${signed}` : undefined,
    event_day: ended ? `Ended ${ended}` : shortDay(eventDate),
  };
}

export function stageNotes(stage: PrismLifecycleStage, stageChecklist: PrismEventStageChecklist | null, eventDate: string): Partial<Record<PrismLifecycleStage, string>> {
  const progress = checklistProgress(stage, stageChecklist?.checklist ?? []);
  const notes = trackNotes(stageChecklist?.track, eventDate);
  if (stage === "planning" || stage === "closure_archive") notes.planning = stage === "planning" ? progress : "Done";
  notes[stage] = stage === "event_day" ? "Now" : progress ?? notes[stage];
  return notes;
}

const CONFORME_STEPS = new Set(["conforme-sent", "client-signature"]);

/** The workspace page a step opens, when it is not the overview itself. */
function stepTab(item: PrismStageChecklistItem): DetailTab | null {
  return isDetailTab(item.targetTab) && item.targetTab !== "overview" ? item.targetTab : null;
}

const isActionable = (item: PrismStageChecklistItem) => item.status === "todo" || item.status === "late";
const awaitsSignature = (item: PrismStageChecklistItem) => item.key === "client-signature" && (item.status === "waiting" || item.status === "late");

type StepHandlers = {
  eventId: string;
  onOpenTab: (tab: DetailTab) => void;
  onOpenConforme?: () => void;
  onRemindConforme?: () => void;
};

/** While the client has not signed: open the conforme, and remind them (filled once it is late). */
function RemindAction({ item, actionClass, onOpenConforme, onRemindConforme }: { item: PrismStageChecklistItem; actionClass: string; onOpenConforme?: () => void; onRemindConforme: () => void }) {
  return (
    <>
      {onOpenConforme ? <button type="button" onClick={onOpenConforme} className="h-8 shrink-0 rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:bg-muted">Open</button> : null}
      <button type="button" onClick={onRemindConforme} className={cx(actionClass, item.status === "late" && "border-primary bg-primary text-primary-foreground hover:bg-primary")}>Remind client</button>
    </>
  );
}

/** The step's button: remind the client, open the conforme, jump to the venue visit, or open the step's page. */
function stepAction(item: PrismStageChecklistItem, actionClass: string, handlers: StepHandlers): ReactNode {
  const { eventId, onOpenTab, onOpenConforme, onRemindConforme } = handlers;
  if (awaitsSignature(item) && onRemindConforme) return <RemindAction item={item} actionClass={actionClass} onOpenConforme={onOpenConforme} onRemindConforme={onRemindConforme} />;
  if (!isActionable(item)) return null;
  const actionLabel = STEP_ACTION[item.key] ?? "Open";
  if (CONFORME_STEPS.has(item.key) && onOpenConforme) return <button type="button" onClick={onOpenConforme} className={actionClass}>{actionLabel}</button>;
  if (item.key === "ocular-visit") return <a href={`#${OCULAR_VISIT_ANCHOR}`} className={actionClass}>{actionLabel}</a>;
  const tab = stepTab(item);
  return tab ? <RouteLink href={eventWorkspaceHref(eventId, tab)} onNavigate={() => onOpenTab(tab)} className={actionClass}>{actionLabel}</RouteLink> : null;
}

/** A done step shows a check; one without a button opens its page from a chevron. */
function stepTrailing(item: PrismStageChecklistItem, hasAction: boolean, { eventId, onOpenTab }: StepHandlers): ReactNode {
  if (item.status === "done") return <CircleCheck aria-label="Done" className="size-5 shrink-0 text-success" />;
  const tab = stepTab(item);
  if (hasAction || !tab) return null;
  return <RouteLink href={eventWorkspaceHref(eventId, tab)} onNavigate={() => onOpenTab(tab)} aria-label={`Open ${item.label}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><ChevronRight aria-hidden className="size-4" /></RouteLink>;
}

function StepRow({ item, primary, ...handlers }: StepHandlers & { item: PrismStageChecklistItem; primary: boolean }) {
  const actionClass = cx(
    "inline-flex h-8 shrink-0 items-center rounded-lg px-3 text-xs font-semibold transition-colors",
    primary ? "bg-primary text-primary-foreground hover:opacity-90" : "border border-border bg-card text-foreground hover:bg-muted",
  );
  const action = stepAction(item, actionClass, handlers);
  return (
    <ChecklistRow
      icon={STEP_ICON[item.key] ?? CircleDot}
      tone={STATUS_TONE[item.status]}
      title={item.label}
      detail={item.detail}
      detailTone={item.status === "late" ? "danger" : undefined}
      muted={item.status === "later"}
      trailing={<>{action}{stepTrailing(item, action !== null, handlers)}</>}
    />
  );
}

const FOOTER_BUTTON = "inline-flex h-8 shrink-0 items-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted";

/** What moves the stage on from its footer: start onsite near the day, or record the end and close out. */
function StageFooterAction({ event, stage, busy, canStartEventDay, onStartEventDay, onOpenTab }: {
  event: PrismEvent;
  stage: PrismLifecycleStage;
  busy: boolean;
  canStartEventDay: boolean;
  onStartEventDay: () => void;
  onOpenTab: (tab: DetailTab) => void;
}) {
  if (stage === "planning" && canStartEventDay && isEventDayClose(event.eventDate)) {
    return <button type="button" disabled={busy} onClick={onStartEventDay} className={cx(FOOTER_BUTTON, "border-primary bg-primary text-primary-foreground hover:bg-primary")}>Start onsite</button>;
  }
  if (stage !== "event_day" && stage !== "closure_archive") return null;
  return <RouteLink href={eventWorkspaceHref(event.id, "closure")} onNavigate={() => onOpenTab("closure")} className={FOOTER_BUTTON}>{stage === "event_day" ? "Record the end" : "Open close-out"}</RouteLink>;
}

function StageChecklist({ event, stage, stageChecklist, busy, canStartEventDay, onStartEventDay, onRunCompliance, onOpenTab, onOpenConforme, onRemindConforme }: {
  event: PrismEvent;
  stage: PrismLifecycleStage;
  stageChecklist: PrismEventStageChecklist | null;
  busy: boolean;
  canStartEventDay: boolean;
  onStartEventDay: () => void;
  onRunCompliance: () => void;
  onOpenTab: (tab: DetailTab) => void;
  onOpenConforme?: () => void;
  onRemindConforme?: () => void;
}) {
  const items = stageChecklist?.checklist ?? [];
  const firstAction = items.findIndex((item) => item.status === "late" || item.status === "todo");
  return (
    <EventPageCard
      id="overview-stage-checklist"
      title={CHECKLIST_TITLE[stage]}
      aside={checklistProgress(stage, items)}
      action={<button type="button" disabled={busy} onClick={onRunCompliance} className="text-xs font-medium text-primary hover:underline disabled:opacity-50">Check again</button>}
      footer={<><p className="min-w-0 flex-1 text-xs text-muted-foreground">{MOVES_ON[stage]}</p><StageFooterAction event={event} stage={stage} busy={busy} canStartEventDay={canStartEventDay} onStartEventDay={onStartEventDay} onOpenTab={onOpenTab} /></>}
    >
      {stageChecklist === null ? <p className="py-2 text-sm text-muted-foreground">Checking where this event stands…</p> : null}
      {stageChecklist && items.length === 0 ? <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground"><Check aria-hidden className="size-4 text-success" />Nothing left in this stage.</p> : null}
      {items.length > 0 ? (
        <ul>
          {items.map((item, index) => <StepRow key={item.key} item={item} eventId={event.id} primary={index === firstAction} onOpenTab={onOpenTab} onOpenConforme={onOpenConforme} onRemindConforme={onRemindConforme} />)}
        </ul>
      ) : null}
    </EventPageCard>
  );
}

function GuestCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(code).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1 font-mono font-semibold text-foreground hover:underline"
      aria-label={`Copy guest code ${code}`}
    >
      {code}
      {copied ? <Check className="size-3.5 text-success" aria-hidden /> : <Copy className="size-3.5 text-muted-foreground" aria-hidden />}
    </button>
  );
}

/** The big figure at the header's right: days to go, live, or how many close gates passed. */
function headerFigure(event: PrismEvent, stage: PrismLifecycleStage, stageChecklist: PrismEventStageChecklist | null, todayKey: string) {
  if (stage === "event_day") return { value: "Live", label: "today" };
  if (stage === "closure_archive") {
    const items = stageChecklist?.checklist ?? [];
    return items.length ? { value: `${items.filter((item) => item.status === "done").length} of ${items.length}`, label: "close gates passed" } : undefined;
  }
  const countdown = eventCountdown(event.eventDate, todayKey);
  if (!countdown || countdown.days < 0) return undefined;
  if (countdown.days === 0) return { value: "Today", label: "event day" };
  return { value: `${countdown.days} ${countdown.days === 1 ? "day" : "days"}`, label: "until the event" };
}

export type PortalInvitationAction = { busy: boolean; onResend: () => void; feedback?: { tone: "success" | "error" | string; text: string } | null };

/** Resend the client's portal invitation, and how the last send went. */
function InvitationResend({ invitation }: { invitation: PortalInvitationAction }) {
  return (
    <>
      <button type="button" disabled={invitation.busy} onClick={invitation.onResend} className="font-semibold text-primary hover:underline disabled:opacity-50">{invitation.busy ? "Sending…" : "Resend invitation"}</button>
      {invitation.feedback ? <span role="status" className={invitation.feedback.tone === "error" ? "text-danger" : "text-success"}>{invitation.feedback.text}</span> : null}
    </>
  );
}

function OverviewHeader({ event, stage, stageChecklist, briefing, glance, coverUrl, todayKey, invitation }: {
  event: PrismEvent;
  stage: PrismLifecycleStage;
  stageChecklist: PrismEventStageChecklist | null;
  briefing?: Pick<PrismBriefing, "venue" | "guestCount"> | null;
  glance?: EventOverviewGlance;
  coverUrl?: string;
  todayKey: string;
  invitation?: PortalInvitationAction;
}) {
  const venue = briefing?.venue || event.venue || "Venue to be confirmed";
  const activity = glance?.clientActivity ? clientActivityLine(event.clientName, glance.clientActivity, todayKey) : null;
  return (
    <EventPageHeader
      eventName={event.eventName}
      eventDate={event.eventDate}
      eventType={event.eventType}
      coverUrl={coverUrl}
      facts={`${event.clientName} · ${formatPortalDate(event.eventDate)} · ${venue}${briefing?.guestCount ? ` · ${briefing.guestCount} guests` : ""}`}
      extra={
        <>
          <span>Client portal <b className="font-semibold text-foreground">{label(event.clientPortalStatus).toLowerCase()}</b></span>
          {activity ? <span className={activity.quiet ? "font-medium text-attention" : undefined}>{activity.text}</span> : null}
          {invitation ? <InvitationResend invitation={invitation} /> : null}
          {event.guestAccessCode ? <span className="inline-flex items-center gap-1.5">Guest code <GuestCode code={event.guestAccessCode} /></span> : null}
        </>
      }
      figure={headerFigure(event, stage, stageChecklist, todayKey)}
    />
  );
}

/** What the client has paid against the current milestones, and what is due next. */
function MoneyCard({ eventId, milestones, onOpenTab }: { eventId: string; milestones: PrismPaymentMilestone[]; onOpenTab: (tab: DetailTab) => void }) {
  const current = milestones.filter((milestone) => !milestone.supersededAt);
  const total = current.reduce((sum, milestone) => sum + milestone.amount, 0);
  const paid = current.reduce((sum, milestone) => sum + milestone.amountPaid, 0);
  const next = current.filter((milestone) => milestone.remainingBalance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return <PaymentProgressCard paid={paid} total={total} nextLine={nextPaymentLine(next)} action={<RouteLink href={eventWorkspaceHref(eventId, "billing")} onNavigate={() => onOpenTab("billing")} className="text-xs font-medium text-primary hover:underline">Billing</RouteLink>} />;
}

/**
 * One event at a glance, the same at every lifecycle stage: what it is and when, where it stands on the six-stage
 * track, the steps that finish this stage (each opening the page that owns it) and what moves it on, then money and
 * what is dated next. It replaces four lists of the same work: the next step, Needs you, Readiness and At a glance.
 */
export function EventWorkspaceOverview({
  event, stageChecklist, canStartEventDay, busy, onStartEventDay, onRunCompliance, onOpenTab, onOpenConforme, onRemindConforme, invitation, followUp, ocularVisit, briefing, milestones, glance, coverUrl,
}: {
  event: PrismEvent;
  stageChecklist: PrismEventStageChecklist | null;
  canStartEventDay: boolean;
  busy: boolean;
  onStartEventDay: () => void;
  onRunCompliance: () => void;
  onOpenTab: (tab: DetailTab) => void;
  /** Opens the conforme for this event's inquiry, for the conforme steps. */
  onOpenConforme?: () => void;
  /** Sends the client a reminder to sign the conforme. */
  onRemindConforme?: () => void;
  /** Re-sends the client's portal invitation while they have not opened it. */
  invitation?: PortalInvitationAction;
  /** Stage work that has its own controls, such as the conforme's follow-up drafts. */
  followUp?: ReactNode;
  /** The venue visit's controls while it is open; the visit step points here. */
  ocularVisit?: ReactNode;
  briefing?: Pick<PrismBriefing, "venue" | "guestCount"> | null;
  milestones?: PrismPaymentMilestone[];
  glance?: EventOverviewGlance;
  coverUrl?: string;
}) {
  const todayKey = glance?.todayKey ?? prismCalendarDateKey();
  const stage = stageChecklist?.lifecycleStage ?? derivePrismLifecycleStage(event);
  return (
    <div className="space-y-4">
      <OverviewHeader event={event} stage={stage} stageChecklist={stageChecklist} briefing={briefing} glance={glance} coverUrl={coverUrl} todayKey={todayKey} invitation={invitation} />
      <JourneyTrack steps={lifecycleSteps(stage, stageNotes(stage, stageChecklist, event.eventDate), stageProgress(stageChecklist))} />
      {isPrismCloseOutOwed(event, todayKey) ? <CloseOutPrompt eventId={event.id} onOpenTab={onOpenTab} /> : null}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 gap-4">
        <StageChecklist
          event={event}
          stage={stage}
          stageChecklist={stageChecklist}
          busy={busy}
          canStartEventDay={canStartEventDay}
          onStartEventDay={onStartEventDay}
          onRunCompliance={onRunCompliance}
          onOpenTab={onOpenTab}
          onOpenConforme={onOpenConforme}
          onRemindConforme={onRemindConforme}
        />
        <AlsoWaiting glance={glance} />
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4">
          {milestones ? <MoneyCard eventId={event.id} milestones={milestones} onOpenTab={onOpenTab} /> : null}
          <OverviewComingUp eventId={event.id} items={glance?.comingUp} todayKey={todayKey} />
        </div>
      </div>
      {followUp}
      {ocularVisit ? <div id={OCULAR_VISIT_ANCHOR} className="scroll-mt-20">{ocularVisit}</div> : null}
    </div>
  );
}

