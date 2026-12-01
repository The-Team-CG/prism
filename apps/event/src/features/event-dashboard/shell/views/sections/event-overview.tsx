"use client";

import { useState, type ReactNode } from "react";
import {
  Archive, Banknote, Check, ChevronRight, CircleCheck, CircleDot, ClipboardList, Copy, FilePen, FileSignature, Files, Hourglass, ListChecks, Map, MapPin,
  Package, PackageCheck, ReceiptText, ScanLine, Send, Star, ThumbsUp, Ticket, TriangleAlert, Truck, UsersRound, Wallet, type LucideIcon,
} from "lucide-react";
import {
  derivePrismLifecycleStage, hasEventDatePassed, prismCalendarDateKey, type PrismBriefing, type PrismDefenseReadiness, type PrismEvent,
  type PrismLifecycleStage, type PrismPaymentMilestone, type PrismStageChecklistItem, type PrismStageChecklistStatus,
} from "@prism/types";
import Link from "next/link";
import { AttentionList, EventCover, StageTimeline, eventCountdown } from "@prism/ui/event-cards";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { OverlayIcon, type OverlayTone } from "@prism/ui/overlay";
import { formatPeso } from "@prism/ui/payment-track";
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

/**
 * The event's date has passed but nobody recorded its end, so it is still in an earlier stage on paper: it is owed its
 * close-out, which the overview asks for before anything else.
 */
export function needsCloseOut(event: Pick<PrismEvent, "eventDate" | "archived" | "actualEndedAt">, stage: PrismLifecycleStage, todayKey: string): boolean {
  if (event.archived || event.actualEndedAt || stage === "event_day" || stage === "closure_archive") return false;
  return hasEventDatePassed(event.eventDate, todayKey);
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
    <section aria-labelledby="overview-also-waiting" className="rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4">
      <div className="flex items-baseline gap-3">
        <h2 id="overview-also-waiting" className="text-base font-semibold text-foreground">Also waiting on you</h2>
        <span className="text-xs text-muted-foreground">{attention.total}</span>
        <Link href="/dashboard" className="ml-auto text-xs font-medium text-primary hover:underline">Open in Inbox</Link>
      </div>
      <div className="mt-3"><AttentionList lines={lines} more={attention.total - lines.length} link={Link} /></div>
    </section>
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
export function stageNotes(stage: PrismLifecycleStage, readiness: PrismDefenseReadiness | null, eventDate: string): Partial<Record<PrismLifecycleStage, string>> {
  const track = readiness?.track;
  const checklist = readiness?.checklist ?? [];
  const done = checklist.filter((item) => item.status === "done").length;
  const progress = checklist.length ? (stage === "closure_archive" ? `${done} of ${checklist.length} gates` : `${done} of ${checklist.length} done`) : undefined;
  const accepted = shortDay(track?.acceptedAt);
  const approved = shortDay(track?.proposalApprovedAt);
  const signed = shortDay(track?.conformeSignedAt);
  const ended = shortDay(track?.endedAt);
  const notes: Partial<Record<PrismLifecycleStage, string>> = {
    inquiry: accepted ? `Accepted ${accepted}` : undefined,
    briefing_proposal: approved ? `Approved ${approved}` : undefined,
    conforme: signed ? `Signed ${signed}` : undefined,
    event_day: ended ? `Ended ${ended}` : shortDay(eventDate),
  };
  if (stage === "planning" || stage === "closure_archive") notes.planning = stage === "planning" ? progress : "Done";
  notes[stage] = stage === "event_day" ? "Now" : progress ?? notes[stage];
  return notes;
}

function StepRow({ item, eventId, primary, onOpenTab, onOpenConforme, onRemindConforme }: {
  item: PrismStageChecklistItem;
  eventId: string;
  primary: boolean;
  onOpenTab: (tab: DetailTab) => void;
  onOpenConforme?: () => void;
  onRemindConforme?: () => void;
}) {
  const icon = STEP_ICON[item.key] ?? CircleDot;
  const tab = isDetailTab(item.targetTab) ? item.targetTab : null;
  const actionable = item.status === "todo" || item.status === "late";
  const actionClass = cx(
    "inline-flex h-8 shrink-0 items-center rounded-lg px-3 text-xs font-semibold transition-colors",
    primary ? "bg-primary text-primary-foreground hover:opacity-90" : "border border-border bg-card text-foreground hover:bg-muted",
  );
  const actionLabel = STEP_ACTION[item.key] ?? "Open";
  let action: ReactNode = null;
  if (item.key === "client-signature" && (item.status === "waiting" || item.status === "late") && onRemindConforme) {
    action = (
      <>
        {onOpenConforme ? <button type="button" onClick={onOpenConforme} className="h-8 shrink-0 rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:bg-muted">Open</button> : null}
        <button type="button" onClick={onRemindConforme} className={cx(actionClass, item.status === "late" && "border-primary bg-primary text-primary-foreground hover:bg-primary")}>Remind client</button>
      </>
    );
  } else if (actionable && (item.key === "conforme-sent" || item.key === "client-signature") && onOpenConforme) {
    action = <button type="button" onClick={onOpenConforme} className={actionClass}>{actionLabel}</button>;
  } else if (actionable && item.key === "ocular-visit") {
    action = <a href={`#${OCULAR_VISIT_ANCHOR}`} className={actionClass}>{actionLabel}</a>;
  } else if (actionable && tab && tab !== "overview") {
    action = <RouteLink href={eventWorkspaceHref(eventId, tab)} onNavigate={() => onOpenTab(tab)} className={actionClass}>{actionLabel}</RouteLink>;
  }
  const trailing = item.status === "done"
    ? <CircleCheck aria-label="Done" className="size-5 shrink-0 text-success" />
    : !action && tab && tab !== "overview"
      ? <RouteLink href={eventWorkspaceHref(eventId, tab)} onNavigate={() => onOpenTab(tab)} aria-label={`Open ${item.label}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><ChevronRight aria-hidden className="size-4" /></RouteLink>
      : null;
  return (
    <li className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
      <OverlayIcon icon={icon} tone={STATUS_TONE[item.status]} className="size-9 rounded-lg [&>svg]:size-4" />
      <div className="min-w-0 flex-1">
        <p className={cx("truncate text-sm font-semibold", item.status === "later" ? "text-muted-foreground" : "text-foreground")}>{item.label}</p>
        <p className={cx("truncate text-xs", item.status === "late" ? "font-semibold text-danger" : "text-muted-foreground")}>{item.detail}</p>
      </div>
      {action}
      {trailing}
    </li>
  );
}

function StageChecklist({ event, stage, readiness, busy, canStartEventDay, onStartEventDay, onRunCompliance, onOpenTab, onOpenConforme, onRemindConforme }: {
  event: PrismEvent;
  stage: PrismLifecycleStage;
  readiness: PrismDefenseReadiness | null;
  busy: boolean;
  canStartEventDay: boolean;
  onStartEventDay: () => void;
  onRunCompliance: () => void;
  onOpenTab: (tab: DetailTab) => void;
  onOpenConforme?: () => void;
  onRemindConforme?: () => void;
}) {
  const items = readiness?.checklist ?? [];
  const done = items.filter((item) => item.status === "done").length;
  const firstAction = items.findIndex((item) => item.status === "late" || item.status === "todo");
  const footerButton = "inline-flex h-8 shrink-0 items-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted";
  let footerAction: ReactNode = null;
  if (stage === "planning" && canStartEventDay && isEventDayClose(event.eventDate)) {
    footerAction = <button type="button" disabled={busy} onClick={onStartEventDay} className={cx(footerButton, "border-primary bg-primary text-primary-foreground hover:bg-primary")}>Start onsite</button>;
  } else if (stage === "event_day" || stage === "closure_archive") {
    footerAction = <RouteLink href={eventWorkspaceHref(event.id, "closure")} onNavigate={() => onOpenTab("closure")} className={footerButton}>{stage === "event_day" ? "Record the end" : "Open close-out"}</RouteLink>;
  }
  return (
    <section aria-labelledby="overview-stage-checklist" className="flex flex-col rounded-2xl border border-border bg-card">
      <div className="flex items-baseline gap-3 px-5 pt-4 max-sm:px-4">
        <h2 id="overview-stage-checklist" className="text-base font-semibold text-foreground">{CHECKLIST_TITLE[stage]}</h2>
        <span className="ml-auto text-xs text-muted-foreground">{items.length ? `${done} of ${items.length} ${stage === "closure_archive" ? "gates" : "done"}` : ""}</span>
        <button type="button" disabled={busy} onClick={onRunCompliance} className="text-xs font-medium text-primary hover:underline disabled:opacity-50">Check again</button>
      </div>
      {readiness === null ? <p className="px-5 py-4 text-sm text-muted-foreground max-sm:px-4">Checking where this event stands…</p> : null}
      {readiness && items.length === 0 ? <p className="flex items-center gap-2 px-5 py-4 text-sm text-muted-foreground max-sm:px-4"><Check aria-hidden className="size-4 text-success" />Nothing left in this stage.</p> : null}
      {items.length > 0 ? (
        <ul className="px-5 max-sm:px-4">
          {items.map((item, index) => <StepRow key={item.key} item={item} eventId={event.id} primary={index === firstAction} onOpenTab={onOpenTab} onOpenConforme={onOpenConforme} onRemindConforme={onRemindConforme} />)}
        </ul>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-border bg-background/60 px-5 py-3 max-sm:px-4">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">{MOVES_ON[stage]}</p>
        {footerAction}
      </div>
    </section>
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
function headerFigure(event: PrismEvent, stage: PrismLifecycleStage, readiness: PrismDefenseReadiness | null, todayKey: string) {
  if (stage === "event_day") return { value: "Live", label: "today" };
  if (stage === "closure_archive") {
    const items = readiness?.checklist ?? [];
    return items.length ? { value: `${items.filter((item) => item.status === "done").length} of ${items.length}`, label: "close gates passed" } : undefined;
  }
  const countdown = eventCountdown(event.eventDate, todayKey);
  if (!countdown || countdown.days < 0) return undefined;
  if (countdown.days === 0) return { value: "Today", label: "event day" };
  return { value: `${countdown.days} ${countdown.days === 1 ? "day" : "days"}`, label: "until the event" };
}

export type PortalInvitationAction = { busy: boolean; onResend: () => void; feedback?: { tone: "success" | "error" | string; text: string } | null };

function OverviewHeader({ event, stage, readiness, briefing, glance, coverUrl, todayKey, invitation }: {
  event: PrismEvent;
  stage: PrismLifecycleStage;
  readiness: PrismDefenseReadiness | null;
  briefing?: Pick<PrismBriefing, "venue" | "guestCount"> | null;
  glance?: EventOverviewGlance;
  coverUrl?: string;
  todayKey: string;
  invitation?: PortalInvitationAction;
}) {
  const date = new Date(`${event.eventDate.slice(0, 10)}T00:00:00+08:00`);
  const venue = briefing?.venue || event.venue || "Venue to be confirmed";
  const figure = headerFigure(event, stage, readiness, todayKey);
  const activity = glance?.clientActivity ? clientActivityLine(event.clientName, glance.clientActivity, todayKey) : null;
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
          <p className="mt-1 text-sm text-muted-foreground">{event.clientName} · {formatPortalDate(event.eventDate)} · {venue}{briefing?.guestCount ? ` · ${briefing.guestCount} guests` : ""}</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>Client portal <b className="font-semibold text-foreground">{label(event.clientPortalStatus).toLowerCase()}</b></span>
            {activity ? <span className={activity.quiet ? "font-medium text-attention" : undefined}>{activity.text}</span> : null}
            {invitation ? <button type="button" disabled={invitation.busy} onClick={invitation.onResend} className="font-semibold text-primary hover:underline disabled:opacity-50">{invitation.busy ? "Sending…" : "Resend invitation"}</button> : null}
            {invitation?.feedback ? <span role="status" className={invitation.feedback.tone === "error" ? "text-danger" : "text-success"}>{invitation.feedback.text}</span> : null}
            {event.guestAccessCode ? <span className="inline-flex items-center gap-1.5">Guest code <GuestCode code={event.guestAccessCode} /></span> : null}
          </p>
        </div>
        {figure ? (
          <div className="shrink-0 pt-3 text-right max-sm:hidden">
            <p className="font-heading text-2xl font-bold leading-none text-foreground">{figure.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{figure.label}</p>
          </div>
        ) : null}
      </div>
    </header>
  );
}

/** What the client has paid against the current milestones, and what is due next. */
function MoneyCard({ eventId, milestones, onOpenTab }: { eventId: string; milestones: PrismPaymentMilestone[]; onOpenTab: (tab: DetailTab) => void }) {
  const current = milestones.filter((milestone) => !milestone.supersededAt);
  const total = current.reduce((sum, milestone) => sum + milestone.amount, 0);
  if (total <= 0) return null;
  const paid = current.reduce((sum, milestone) => sum + milestone.amountPaid, 0);
  const next = current.filter((milestone) => milestone.remainingBalance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return (
    <section aria-labelledby="overview-money" className="rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4">
      <div className="flex items-center gap-3">
        <OverlayIcon icon={Banknote} tone="success" className="size-9 rounded-lg [&>svg]:size-4" />
        <h2 id="overview-money" className="text-base font-semibold text-foreground">Money</h2>
        <RouteLink href={eventWorkspaceHref(eventId, "billing")} onNavigate={() => onOpenTab("billing")} className="ml-auto text-xs font-medium text-primary hover:underline">Billing</RouteLink>
      </div>
      <p className="mt-3 font-heading text-2xl font-bold tabular-nums text-foreground">{formatPeso(paid)} <span className="text-sm font-normal text-muted-foreground">of {formatPeso(total)} paid</span></p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, (paid / total) * 100)}%` }} /></div>
      <p className="mt-2 text-xs text-muted-foreground">{next ? `${next.label} ${formatPeso(next.remainingBalance)} due ${formatPortalDate(next.dueDate)}` : "Paid in full"}</p>
    </section>
  );
}

/**
 * One event at a glance, the same at every lifecycle stage: what it is and when, where it stands on the six-stage
 * track, the steps that finish this stage (each opening the page that owns it) and what moves it on, then money and
 * what is dated next. It replaces four lists of the same work: the next step, Needs you, Readiness and At a glance.
 */
export function EventWorkspaceOverview({
  event, readiness, canStartEventDay, busy, onStartEventDay, onRunCompliance, onOpenTab, onOpenConforme, onRemindConforme, invitation, followUp, ocularVisit, briefing, milestones, glance, coverUrl,
}: {
  event: PrismEvent;
  readiness: PrismDefenseReadiness | null;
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
  const stage = readiness?.lifecycleStage ?? derivePrismLifecycleStage(event);
  const items = readiness?.checklist ?? [];
  const progress = items.length ? items.filter((item) => item.status === "done").length / items.length : 0;
  return (
    <div className="space-y-4">
      <OverviewHeader event={event} stage={stage} readiness={readiness} briefing={briefing} glance={glance} coverUrl={coverUrl} todayKey={todayKey} invitation={invitation} />
      <StageTimeline stage={stage} progress={progress} notes={stageNotes(stage, readiness, event.eventDate)} />
      {needsCloseOut(event, stage, todayKey) ? <CloseOutPrompt eventId={event.id} onOpenTab={onOpenTab} /> : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
        <StageChecklist
          event={event}
          stage={stage}
          readiness={readiness}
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
        <div className="grid min-w-0 gap-4">
          {milestones ? <MoneyCard eventId={event.id} milestones={milestones} onOpenTab={onOpenTab} /> : null}
          <OverviewComingUp eventId={event.id} items={glance?.comingUp} todayKey={todayKey} />
        </div>
      </div>
      {followUp}
      {ocularVisit ? <div id={OCULAR_VISIT_ANCHOR} className="scroll-mt-20">{ocularVisit}</div> : null}
    </div>
  );
}

