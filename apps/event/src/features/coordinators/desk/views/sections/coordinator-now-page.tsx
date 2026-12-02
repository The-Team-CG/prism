"use client";

import { useEffect, useState } from "react";
import { ChevronRight, CircleCheck, Clock, MessageSquare, MoreHorizontal, Navigation, Phone, Radio, Truck, type LucideIcon } from "lucide-react";
import type { PrismCoordinatorAssignment, PrismCoordinatorRoleView, PrismEvent } from "@prism/types";
import { prismCalendarDateKey } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@prism/ui/components/dropdown-menu";
import { formatPortalDate, formatPortalTime } from "@prism/ui/format-date";
import { PrismEmptyLine, PrismSection, PrismStatRow } from "@prism/ui/page-blocks";
import { cn } from "@/app/components/ui/utils";
import { pmcmSupportContactFromEnvironment } from "@/lib/portal-urls";
import { label } from "@/features/pmcm-kit";
import { CoordinatorRoleBriefCard } from "@/features/coordinators/role-briefs/views/coordinator-role-brief-card";
import { eventCountdown, eventPhase, formatCountdown, issueTone, lateLabel, minutesLate, quickAttendanceMode, runSheetNowAndNext, shiftNextUp, taskDue, taskTone, type EventPhase, type ShiftItem, type ShiftTone } from "../../model/coordinator-shift";
import { coordinatorAttendanceRecordLine } from "../../model/coordinator-view-copy";
import { canCoordinatorUpdateTask, confirmedSupplierChecks, recordedAttendanceLabel, supplierSiteState, type SupplierSiteAction } from "../../model/coordinators-desk-rules";
import { canCheckSuppliers, type CoordinatorOperatorActionsModel, type CoordinatorTaskActionsModel } from "./coordinator-operator-sections";
import { CoordinatorAttendanceControl, CoordinatorBriefing, CoordinatorRoleError, CoordinatorRoleLoading, type CoordinatorAttendanceFormModel } from "./coordinator-role-sections";
import { CoordinatorAssignmentActions } from "./coordinator-view-sections";
import { FORM_ALERT } from "./coordinator-view-primitives";

export type CoordinatorNowView = "tasks" | "messages" | "run-sheet";

/** Seconds left on the running segment, counting down between refreshes. */
function useCountdown(secondsRemaining: number | undefined): number | undefined {
  const [left, setLeft] = useState(secondsRemaining);
  useEffect(() => {
    setLeft(secondsRemaining);
    if (secondsRemaining === undefined) return;
    const started = Date.now();
    const timer = window.setInterval(() => setLeft(Math.max(0, secondsRemaining - Math.floor((Date.now() - started) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [secondsRemaining]);
  return left;
}

/** The time now, ticking each minute, for "4 h late". */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

const INK_CARD = "rounded-2xl bg-ink px-4 py-4 text-ink-foreground sm:px-5";

type Segment = NonNullable<ReturnType<typeof runSheetNowAndNext>["next"]>;

function segmentLine(segment: Segment, lead: string): string {
  return `${lead} ${formatPortalTime(segment.plannedStartAt, "")} · ${segment.title}${segment.location ? ` · ${segment.location}` : ""}`;
}

/**
 * What the live card says. The top bar already names the event, so the card leads with the programme: what is on,
 * else what comes next, else why there is nothing to show yet.
 */
function liveCopy(event: PrismEvent, authored: boolean, now?: Segment, next?: Segment) {
  const today = `Today${event.venue ? ` · ${event.venue}` : ""}`;
  if (now) return { label: [`On now${now.location ? ` · ${now.location}` : ""}`, `${formatPortalTime(now.plannedStartAt, "")} – ${formatPortalTime(now.plannedEndAt, "")}`].join(" · "), title: now.title, footer: next ? segmentLine(next, "Next at") : "Last item on today's run sheet." };
  if (!authored) return { label: today, title: "Run sheet not published yet", footer: "PMCM's programme for the day shows here once it is out." };
  if (next) return { label: today, title: `Up next: ${next.title}`, footer: segmentLine(next, "Starts at") };
  return { label: today, title: "Programme finished", footer: "Everything on the run sheet is done." };
}

/** On the day: what is on now, how far through it is and how long is left, and what follows. */
function LiveNow({ event, roleView, onNavigate }: { event: PrismEvent; roleView: PrismCoordinatorRoleView | null; onNavigate: (view: CoordinatorNowView) => void }) {
  const { now, next, secondsRemaining, progress } = runSheetNowAndNext(roleView?.schedule, roleView?.timer);
  const left = useCountdown(now ? secondsRemaining : undefined);
  const authored = Boolean(roleView?.schedule?.authored);
  const copy = liveCopy(event, authored, now, next);
  return (
    <section aria-label="On now" className={cn(INK_CARD, "flex items-center gap-x-5")}>
      <div className="grid min-w-0 flex-1 gap-2">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-xs text-ink-foreground/65">{copy.label}</p>
          {left !== undefined ? <p className="shrink-0 text-xl font-bold leading-none tabular-nums sm:hidden" aria-hidden>{formatCountdown(left)}</p> : null}
        </div>
        <h2 className="text-lg font-semibold leading-tight sm:text-xl">{copy.title}</h2>
        {now && progress !== undefined ? (
          <div className="h-1.5 overflow-hidden rounded-full bg-ink-foreground/15" role="progressbar" aria-label="Segment progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, progress * 100)}%` }} />
          </div>
        ) : null}
        <p className="text-sm text-ink-foreground/75">{copy.footer}</p>
      </div>
      {left !== undefined ? (
        <div className="grid justify-items-end gap-1 max-sm:hidden">
          <p className="text-3xl font-bold leading-none tabular-nums" aria-label={`${formatCountdown(left)} left`}>{formatCountdown(left)}</p>
          <p className="text-xs text-ink-foreground/65">left in this segment</p>
        </div>
      ) : null}
      {authored ? (
        <Button type="button" variant="outline" className="min-h-10 border-ink-foreground bg-ink-foreground text-ink hover:bg-ink-foreground/90 max-sm:hidden" onClick={() => onNavigate("run-sheet")}>Run sheet</Button>
      ) : null}
    </section>
  );
}

/** "10 days to go", "Tomorrow", or that the event is over. */
function leadHeadline(event: PrismEvent, phase: Exclude<EventPhase, "day">): string {
  if (phase === "after") return "Finished";
  const countdown = eventCountdown(event.eventDate, prismCalendarDateKey());
  if (!countdown) return "Coming up";
  return countdown.value === "1" ? "Tomorrow" : `${countdown.value} ${countdown.label}`;
}

/**
 * Before the day: how long until it. After: that it is over. The top bar already names the event, so the card leads
 * with the time and keeps the date, venue and client under it.
 */
function EventCardLead({ event, phase }: { event: PrismEvent; phase: Exclude<EventPhase, "day"> }) {
  return (
    <section aria-label="Your event" className={INK_CARD}>
      <p className="text-xs text-ink-foreground/65">{phase === "before" ? "Your next event" : "Your event"}</p>
      <h2 className="mt-1 text-2xl font-semibold leading-tight tabular-nums">{leadHeadline(event, phase)}</h2>
      <p className="mt-3 border-t border-ink-foreground/15 pt-2.5 text-sm text-ink-foreground/80">
        {[phase === "after" ? `Held ${formatPortalDate(event.eventDate)}` : formatPortalDate(event.eventDate), event.venue, `Client: ${event.clientName}`].filter(Boolean).join(" · ")}
      </p>
    </section>
  );
}

function ArriveButton({ form, onMore }: { form: CoordinatorAttendanceFormModel; onMore: () => void }) {
  return (
    <div className="grid gap-1.5">
      <Button className="min-h-14 text-base font-semibold" disabled={form.busy} onClick={() => form.mark("present")}>I&apos;m here · mark present</Button>
      <button type="button" onClick={onMore} className="justify-self-center py-1 text-sm text-muted-foreground">Late or absent?</button>
      {form.error ? <p role="alert" className="text-sm text-danger">{form.error}</p> : null}
    </div>
  );
}

/** The recorded arrival as one quiet line, with Change while the window is open. */
function RecordedArrival({ form, recorded, onChange }: { form: CoordinatorAttendanceFormModel; recorded: string; onChange: () => void }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm font-medium text-success">
      <CircleCheck className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0">{coordinatorAttendanceRecordLine(recorded, form.markedAt)}</span>
      {form.windowOpen && form.canMark ? <button type="button" onClick={onChange} className="min-h-9 px-1 font-semibold text-muted-foreground hover:text-foreground">Change</button> : null}
    </p>
  );
}

/** Arriving takes one tap. Late and Absent sit behind "Late or absent?", and Absent still asks before it is recorded. */
function QuickAttendance({ form }: { form: CoordinatorAttendanceFormModel }) {
  const [more, setMore] = useState(false);
  const recorded = recordedAttendanceLabel(form.status);
  const mode = quickAttendanceMode(form, Boolean(recorded), more);
  if (mode === "hidden") return null;
  if (mode === "one-tap") return <ArriveButton form={form} onMore={() => setMore(true)} />;
  if (mode === "recorded" && recorded) return <RecordedArrival form={form} recorded={recorded} onChange={() => setMore(true)} />;
  return (
    <PrismSection id="coordinator-attendance-title" title="Your attendance">
      <CoordinatorAttendanceControl attendanceForm={form} />
    </PrismSection>
  );
}

const TILE_TONE: Record<ShiftTone, string> = { urgent: "bg-danger-soft text-danger", attention: "bg-attention-soft text-attention", neutral: "bg-muted text-muted-foreground", done: "bg-success-soft text-success" };
const TEXT_TONE: Record<ShiftTone, string> = { urgent: "text-danger", attention: "text-attention", neutral: "text-muted-foreground", done: "text-success" };

function Tile({ icon: Icon, tone }: { icon: LucideIcon; tone: ShiftTone }) {
  return <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-lg", TILE_TONE[tone])}><Icon className="size-4" /></span>;
}

type Task = PrismCoordinatorRoleView["tasks"][number];

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** When a task or issue is due, said the way it matters now: late by how much, or the time it is due. */
function dueText(due: string | null | undefined, nowMs: number, overdue: boolean): { text: string; tone: ShiftTone } | null {
  const late = minutesLate(due, nowMs);
  if (late !== null) return { text: lateLabel(late), tone: "urgent" };
  if (overdue) return { text: "Overdue", tone: "urgent" };
  return due ? { text: `Due ${formatPortalTime(due, "")}`, tone: "neutral" } : null;
}

function taskStep(task: Task): { label: string; status: string } | null {
  if (task.status === "blocked") return null;
  return task.status === "in_progress" ? { label: "Mark done", status: "done" } : { label: "Start", status: "in_progress" };
}

/** An open issue: what and where, its deadline, and a tap through to Tasks & issues. */
function IssueNextRow({ issue, nowMs, onNavigate }: { issue: Extract<ShiftItem, { kind: "issue" }>["issue"]; nowMs: number; onNavigate: (view: CoordinatorNowView) => void }) {
  const due = dueText(issue.slaDueAt, nowMs, issue.slaStatus === "overdue");
  return (
    <li>
      <button type="button" onClick={() => onNavigate("tasks")} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-raised sm:px-5">
        <Tile icon={Radio} tone={issueTone(issue)} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{issue.title}</span>
          <span className="block truncate text-xs text-muted-foreground">{[`${capitalize(label(issue.severity))} issue`, issue.affectedArea, issue.ownerName || issue.ownerRole].filter(Boolean).join(" · ")}</span>
        </span>
        {due ? <span className={cn("shrink-0 text-xs font-semibold", TEXT_TONE[due.tone])}>{due.text}</span> : null}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </li>
  );
}

function taskNextDue(task: Task, nowMs: number) {
  if (task.status === "blocked") return { text: "Blocked", tone: "urgent" as const };
  return dueText(taskDue(task), nowMs, task.slaStatus === "overdue");
}

function taskNextMeta(task: Task): string {
  if (task.status === "blocked") return task.blockedReason || "Blocked";
  return task.status === "in_progress" ? "Task · in progress" : "Task";
}

/** A task: where it stands, how late, and its one step (filled for the first). */
function TaskNextRow({ task, roleView, nowMs, filled, taskActions }: { task: Task; roleView: PrismCoordinatorRoleView; nowMs: number; filled: boolean; taskActions: CoordinatorTaskActionsModel }) {
  const due = taskNextDue(task, nowMs);
  const step = canCoordinatorUpdateTask(task, roleView) ? taskStep(task) : null;
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <Tile icon={Clock} tone={taskTone(task)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{task.title}</span>
        <span className="block truncate text-xs text-muted-foreground">{taskNextMeta(task)}</span>
      </span>
      {due ? <span className={cn("shrink-0 text-xs font-semibold max-sm:hidden", TEXT_TONE[due.tone])}>{due.text}</span> : null}
      {step ? <Button type="button" size="sm" variant={filled ? "default" : "outline"} className="min-h-10 shrink-0" disabled={taskActions.busy} onClick={() => taskActions.updateStatus(task.id, step.status)}>{step.label}</Button> : null}
    </li>
  );
}

function NextRow({ item, roleView, nowMs, filled, taskActions, onNavigate }: {
  item: ShiftItem;
  roleView: PrismCoordinatorRoleView;
  nowMs: number;
  filled: boolean;
  taskActions: CoordinatorTaskActionsModel;
  onNavigate: (view: CoordinatorNowView) => void;
}) {
  if (item.kind === "issue") return <IssueNextRow issue={item.issue} nowMs={nowMs} onNavigate={onNavigate} />;
  return <TaskNextRow task={item.task} roleView={roleView} nowMs={nowMs} filled={filled} taskActions={taskActions} />;
}

const NEXT_SHOWN = 3;

/** What is waiting on the coordinator: open issues first, then tasks by deadline. Only the first task's step is filled. */
function YourNext({ roleView, taskActions, onNavigate }: { roleView: PrismCoordinatorRoleView; taskActions: CoordinatorTaskActionsModel; onNavigate: (view: CoordinatorNowView) => void }) {
  const nowMs = useNow();
  const items = shiftNextUp(roleView);
  const shown = items.slice(0, NEXT_SHOWN);
  const firstStep = shown.find((item) => item.kind === "task" && canCoordinatorUpdateTask(item.task, roleView) && taskStep(item.task));
  const more = items.length - shown.length;
  return (
    <PrismSection id="coordinator-next" title="Your next" count={items.length || undefined} flush action={more > 0 ? <button type="button" onClick={() => onNavigate("tasks")} className="text-sm font-semibold text-primary">{more} more</button> : undefined}>
      {items.length === 0 ? <PrismEmptyLine icon={CircleCheck} className="px-5 pb-4">Nothing waiting on you right now.</PrismEmptyLine> : (
        <ul className="divide-y divide-border border-t border-border">
          {shown.map((item) => (
            <NextRow key={item.kind === "task" ? item.task.id : item.issue.id} item={item} roleView={roleView} nowMs={nowMs} filled={item === firstStep} taskActions={taskActions} onNavigate={onNavigate} />
          ))}
        </ul>
      )}
      {taskActions.error ? <p role="alert" className={`mx-4 mb-4 sm:mx-5 ${FORM_ALERT}`}>{taskActions.error}</p> : null}
    </PrismSection>
  );
}

type SupplierStatus = PrismCoordinatorRoleView["supplierStatuses"][number];

const SITE_TONE = { success: "text-success", attention: "text-attention", danger: "text-danger", muted: "text-muted-foreground" } as const;

function actionLabel(action: SupplierSiteAction): string {
  if (action.kind === "verify") return "Verify setup";
  if (action.kind === "dispute") return "Dispute setup";
  return `Mark ${action.step.label.toLowerCase()}`;
}

function SupplierRow({ supplier, busy, onAct }: { supplier: SupplierStatus; busy: boolean; onAct: (action: SupplierSiteAction) => void }) {
  const state = supplierSiteState(supplier);
  const status = state.label === "Verified" && supplier.verifiedAt ? `Verified ${formatPortalTime(supplier.verifiedAt, "")}` : state.label;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:px-5">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{supplier.supplierName}</p>
        <p className="truncate text-xs text-muted-foreground">{supplier.category}</p>
      </div>
      <p className={cn("flex items-center gap-1.5 text-xs font-semibold max-sm:order-3 max-sm:col-span-2", SITE_TONE[state.tone])}><span aria-hidden className="size-2 rounded-full bg-current" />{status}</p>
      <div className="flex items-center justify-end gap-1">
        {state.primary ? <Button type="button" size="sm" variant="outline" className="min-h-10" disabled={busy} onClick={() => onAct(state.primary!)}>{actionLabel(state.primary)}</Button> : null}
        {state.more.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="icon" variant="ghost" className="size-10" disabled={busy} aria-label={`More for ${supplier.supplierName}`}><MoreHorizontal className="size-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {state.more.map((action) => <DropdownMenuItem key={actionLabel(action)} className="min-h-10" onSelect={() => onAct(action)}>{actionLabel(action)}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Suppliers on site, one short row each: where it stands, the one thing to do next, and the rest in its menu. Suppliers
 * that need nothing fold away. A note for PMCM goes with the next action.
 */
/** "4 of 6 checked in · 2 need you". */
function checkedInLine(total: number, arrived: number, waiting: number): string | undefined {
  if (!total) return undefined;
  return `${arrived} of ${total} checked in${waiting ? ` · ${waiting} need you` : ""}`;
}

/** Suppliers that need nothing fold under the ones waiting on the coordinator. */
function ShowSettledSuppliers({ settled, all, onToggle }: { settled: SupplierStatus[]; all: boolean; onToggle: () => void }) {
  if (!settled.length) return null;
  return (
    <li>
      <button type="button" onClick={onToggle} className="w-full px-4 py-3 text-left text-sm font-semibold text-primary hover:bg-surface-raised sm:px-5">
        {all ? "Show fewer" : `Show ${settled.length} more · ${settled.map((supplier) => supplier.supplierName).join(", ")}`}
      </button>
    </li>
  );
}

export function CoordinatorSuppliersOnSite({ roleView, actions }: { roleView: PrismCoordinatorRoleView; actions: CoordinatorOperatorActionsModel }) {
  const [note, setNote] = useState("");
  const [noting, setNoting] = useState(false);
  const [all, setAll] = useState(false);
  const suppliers = confirmedSupplierChecks(roleView.supplierStatuses);
  const arrived = suppliers.filter((supplier) => supplier.eventDayStatus && supplier.eventDayStatus !== "not_started").length;
  const waiting = suppliers.filter((supplier) => supplierSiteState(supplier).needsYou);
  const settled = suppliers.filter((supplier) => !supplierSiteState(supplier).needsYou);
  const shown = all || !waiting.length ? [...waiting, ...settled] : waiting;

  function act(supplier: SupplierStatus, action: SupplierSiteAction) {
    const text = note.trim() || undefined;
    if (action.kind === "step") actions.reportSupplierStatus(supplier.id, action.step.status, text);
    else actions.verifySupplier(supplier.id, action.kind === "verify" ? "verified" : "disputed", text);
    setNote("");
    setNoting(false);
  }

  return (
    <PrismSection
      id="coordinator-suppliers-on-site"
      title="Suppliers on site"
      description={checkedInLine(suppliers.length, arrived, waiting.length)}
      flush
      action={suppliers.length ? <Button type="button" size="sm" variant="ghost" aria-expanded={noting} onClick={() => setNoting((open) => !open)}>Note for PMCM</Button> : undefined}
    >
      {noting ? (
        <label className="mx-4 mb-3 grid gap-1 text-xs font-semibold text-muted-foreground sm:mx-5">
          Goes with your next update
          <input value={note} onChange={(event) => setNote(event.target.value)} autoFocus placeholder="What you saw at the setup" className="h-11 rounded-md border border-border bg-background px-3 text-sm font-normal text-foreground" />
        </label>
      ) : null}
      {suppliers.length === 0 ? <PrismEmptyLine icon={Truck} className="px-5 pb-4">No confirmed suppliers to check in yet.</PrismEmptyLine> : (
        <ul className="divide-y divide-border border-t border-border">
          {shown.map((supplier) => <SupplierRow key={supplier.id} supplier={supplier} busy={actions.supplierBusy} onAct={(action) => act(supplier, action)} />)}
          {waiting.length ? <ShowSettledSuppliers settled={settled} all={all} onToggle={() => setAll((open) => !open)} /> : null}
        </ul>
      )}
      {actions.supplierError ? <p role="alert" className={`mx-4 mb-4 sm:mx-5 ${FORM_ALERT}`}>{actions.supplierError}</p> : null}
    </PrismSection>
  );
}

/** Call time, attire, script and the venue with directions. */
function BriefBody({ roleView, event }: { roleView: PrismCoordinatorRoleView; event: PrismEvent }) {
  return (
    <div className="grid gap-4">
      <CoordinatorRoleBriefCard eventId={event.id} />
      <CoordinatorBriefing roleView={roleView} />
    </div>
  );
}

function directionsHref(venue: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue)}`;
}

/** Directions, a call to PMCM when the deployment has a number, and a message either way. */
function BriefActions({ venue, onNavigate }: { venue?: string; onNavigate: (view: CoordinatorNowView) => void }) {
  const { phone } = pmcmSupportContactFromEnvironment();
  return (
    <div className="flex flex-wrap gap-2">
      {venue ? <Button asChild size="sm" variant="outline" className="min-h-10"><a href={directionsHref(venue)} target="_blank" rel="noreferrer"><Navigation className="size-4" aria-hidden />Directions</a></Button> : null}
      {phone ? <Button asChild size="sm" variant="outline" className="min-h-10"><a href={`tel:${phone.replace(/\s+/g, "")}`}><Phone className="size-4" aria-hidden />Call PMCM</a></Button> : null}
      <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={() => onNavigate("messages")}><MessageSquare className="size-4" aria-hidden />Message PMCM</Button>
    </div>
  );
}

function YourBrief({ roleView, event, onNavigate }: { roleView: PrismCoordinatorRoleView; event: PrismEvent; onNavigate: (view: CoordinatorNowView) => void }) {
  return (
    <PrismSection id="coordinator-brief" title="Your brief">
      <div className="grid gap-4">
        <BriefBody roleView={roleView} event={event} />
        <BriefActions venue={roleView.briefing?.venue || event.venue} onNavigate={onNavigate} />
      </div>
    </PrismSection>
  );
}

/** The next few segments after the one on now. */
function ComingUp({ roleView }: { roleView: PrismCoordinatorRoleView }) {
  const { upcoming } = runSheetNowAndNext(roleView.schedule, roleView.timer);
  if (!upcoming.length) return null;
  return (
    <PrismSection id="coordinator-coming-up" title="Coming up">
      <ol className="grid gap-2.5">
        {upcoming.slice(0, 4).map((segment) => (
          <li key={segment.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 text-sm">
            <span className="font-semibold tabular-nums text-foreground">{formatPortalTime(segment.plannedStartAt, "")}</span>
            <span className="min-w-0 truncate text-foreground">{segment.title}{segment.location ? <span className="text-muted-foreground"> · {segment.location}</span> : null}</span>
          </li>
        ))}
      </ol>
    </PrismSection>
  );
}

/** After the day: how it went, from the coordinator's side. */
function DaySummary({ roleView, attendance }: { roleView: PrismCoordinatorRoleView; attendance: string }) {
  const tasks = roleView.tasks.filter((task) => task.status !== "cancelled");
  const done = tasks.filter((task) => task.status === "done").length;
  const resolved = roleView.urgentIssues.filter((issue) => issue.status === "resolved").length;
  return (
    <PrismStatRow
      label="How the day went"
      stats={[
        { label: "Your attendance", value: recordedAttendanceLabel(attendance) ?? "Not recorded" },
        { label: "Tasks done", value: `${done} of ${tasks.length}`, empty: tasks.length === 0 },
        { label: "Issues resolved", value: resolved, empty: roleView.urgentIssues.length === 0 },
      ]}
    />
  );
}

type NowPageProps = {
  event: PrismEvent;
  assignment?: PrismCoordinatorAssignment;
  busy: boolean;
  roleView: PrismCoordinatorRoleView | null;
  roleViewLoading: boolean;
  roleViewError: string | null;
  attendanceForm: CoordinatorAttendanceFormModel;
  taskActions: CoordinatorTaskActionsModel;
  operatorActions: CoordinatorOperatorActionsModel;
  onAcknowledge: () => void;
  onDecline: (reason: string) => void;
  onWithdraw: (reason: string) => void;
  onNavigate: (view: CoordinatorNowView) => void;
};

/** On the day: the work and suppliers on the left, the brief and what comes next beside them. */
function DayWork({ event, roleView, props }: { event: PrismEvent; roleView: PrismCoordinatorRoleView; props: NowPageProps }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <YourNext roleView={roleView} taskActions={props.taskActions} onNavigate={props.onNavigate} />
        {canCheckSuppliers(roleView) ? <CoordinatorSuppliersOnSite roleView={roleView} actions={props.operatorActions} /> : null}
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <YourBrief roleView={roleView} event={event} onNavigate={props.onNavigate} />
        <ComingUp roleView={roleView} />
      </div>
    </div>
  );
}

/** Before or after the day: the brief to prepare with, or how the day went, and what is still open. */
function AroundTheDay({ phase, event, roleView, props }: { phase: Exclude<EventPhase, "day">; event: PrismEvent; roleView: PrismCoordinatorRoleView; props: NowPageProps }) {
  if (phase === "before") return <YourBrief roleView={roleView} event={event} onNavigate={props.onNavigate} />;
  return (
    <>
      <DaySummary roleView={roleView} attendance={props.attendanceForm.status} />
      <YourNext roleView={roleView} taskActions={props.taskActions} onNavigate={props.onNavigate} />
    </>
  );
}

/**
 * Now: the coordinator's home, shaped by where they are. Before the event it is preparation (confirm, brief, venue);
 * on the day it is live (what is on, one-tap arrival, what is next, supplier check-ins, the brief); after, how it went.
 */
export function CoordinatorNowPage(props: NowPageProps) {
  const { event } = props;
  const phase = eventPhase(event.eventDate, prismCalendarDateKey(), event);
  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)] gap-4">
      <QuickAttendance form={props.attendanceForm} />
      {phase === "day" ? <LiveNow event={event} roleView={props.roleView} onNavigate={props.onNavigate} /> : <EventCardLead event={event} phase={phase} />}
      <AnswerPrompt props={props} />
      <NowData phase={phase} props={props} />
    </div>
  );
}

/** PMCM is waiting until the coordinator confirms or declines; nothing shows once they have answered. */
function AnswerPrompt({ props }: { props: NowPageProps }) {
  const { assignment, event } = props;
  if (!assignment) return <PrismEmptyLine>No assignment on this event.</PrismEmptyLine>;
  if (assignment.status === "acknowledged" || assignment.status === "declined") return null;
  return (
    <PrismSection id="coordinator-answer" title="PMCM is waiting for your answer" description={`${assignment.role} · ${formatPortalDate(event.eventDate)}`}>
      <CoordinatorAssignmentActions status={assignment.status} eventName={event.eventName} eventDate={event.eventDate} busy={props.busy} onAcknowledge={props.onAcknowledge} onDecline={props.onDecline} onWithdraw={props.onWithdraw} />
    </PrismSection>
  );
}

/** The event's own data once it loads: its error, the work, or a loading line. */
function NowData({ phase, props }: { phase: EventPhase; props: NowPageProps }) {
  if (props.roleViewError) return <CoordinatorRoleError message={props.roleViewError} />;
  if (!props.roleView) return props.roleViewLoading ? <CoordinatorRoleLoading /> : null;
  return phase === "day" ? <DayWork event={props.event} roleView={props.roleView} props={props} /> : <AroundTheDay phase={phase} event={props.event} roleView={props.roleView} props={props} />;
}
