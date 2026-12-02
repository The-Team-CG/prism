import { DateTimePicker } from "@prism/ui/components/date-time-picker";
import { Empty, EmptyDescription, EmptyHeader } from "@prism/ui/components/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { BellRing, Check, ChevronRight, Ellipsis, Plus, RefreshCw, UserPlus, X } from "lucide-react";
import { PrismHero } from "@prism/ui/page-blocks";
import { useState, type ReactNode } from "react";
import { formatPortalDate, formatPortalDateTime, formatPortalTime } from "@prism/ui/format-date";
import { liveNowNext } from "../model/live-now-next";
import { ResolveIssueControl } from "./resolve-issue-control";
import { COORDINATOR_ROLES, decideEventTaskReassignmentSchema, parseContract, coordinatorRoleLabel } from "@prism/types";

import type {
  PrismEventClearanceLog,
  CoordinatorRole,
  EscalateLiveOpsInput,
  EscalateEventDayTaskInput,
  PrismCoordinator,
  PrismCoordinatorAssignment,
  PrismCoordinatorSuggestion,
  PrismEvent,
  PrismEventDayStatusFeed,
  PrismEventDayTask,
  PrismLiveOps,
  PrismSupplierQuoteRequest,
  PrismUrgentIssue,
  ReplaceCoordinatorAssignmentInput,
  UpdateCoordinatorAttendanceInput,
  UpdateEventDayTaskInput,
  UpdateUrgentIssueInput,
  VerifySupplierStatusInput,
  DecideEventTaskReassignmentInput,
  PrismEventTaskReassignmentRequest,
} from "@prism/types";
import { cx, label } from "@/features/pmcm-kit";
import { isOpenLiveOpsIssue, liveOpsPillClass, orderLiveOpsIssuesForDesk } from "../model/live-ops-workspace-rules";
import { useCoordinatorRowViewModel } from "../view-models/use-coordinator-row-view-model";
import { useEventDayTaskTarget } from "../view-models/use-event-day-task-target";
import type { useLiveOperationsWorkspaceViewModel } from "../view-models/use-live-operations-workspace-view-model";
import Link from "next/link";
import { LiveOpsControlSurface, LiveOpsScheduleDesk, eventRunSheetHref } from "@/features/live-ops/schedule";

type LiveOpsVm = ReturnType<typeof useLiveOperationsWorkspaceViewModel>;

function Pill({ value }: { value: string }) {
  return (
    <span className={cx("rounded-full px-2.5 py-1 text-xs font-semibold capitalize", liveOpsPillClass(value))}>
      {label(value)}
    </span>
  );
}

function Header({ title, count, action }: { title: string; count?: number; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex items-baseline gap-2 text-lg font-semibold text-foreground">
        {title}
        {typeof count === "number" ? <span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span> : null}
      </h3>
      {action}
    </div>
  );
}

/** Button that reveals an inline creation form, so the desk is not a stack of open forms. */
/** The issue form is the urgent action on event day and takes the solid colour; the task form is the quieter second action. */
function FormToggle({ open, controls, label: toggleLabel, onToggle, quiet = false }: { open: boolean; controls: string; label: string; onToggle: () => void; quiet?: boolean }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cx(
        "inline-flex min-h-11 items-center gap-1.5 rounded-md px-4 text-sm font-semibold",
        open || quiet ? "border border-border bg-background text-foreground hover:bg-muted" : "bg-primary text-primary-foreground",
      )}
    >
      {open ? <X className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
      {open ? "Close form" : toggleLabel}
    </button>
  );
}

function Disclosure({ title, summary, children }: { title: string; summary?: string; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-border bg-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
        {title}
        {summary ? <span className="ml-auto text-xs font-normal text-muted-foreground">{summary}</span> : null}
      </summary>
      <div className="border-t border-border p-4 sm:p-5">{children}</div>
    </details>
  );
}

/** Radix Select items cannot be empty strings; this sentinel stands for "not chosen yet" and maps back to "". */
const NO_REPLACEMENT = "none";

/** A compact empty state for a list inside a section card: one sentence, no title of its own. */
function LiveOpsEmpty({ label: emptyLabel }: { label: string }) {
  return (
    <Empty className="border-0 p-4 md:p-4">
      <EmptyHeader>
        <EmptyDescription>{emptyLabel}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export type LiveDeskStage = "before" | "day" | "after";

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

/**
 * The desk's lead, by stage. Before the day it says when the desk opens and what to check first; on the day, the
 * live counts against what is expected (suppliers verified of those booked, coordinators on site of those assigned),
 * open issues coloured; after it, how the day went and the way to closure, instead of a row of zeros.
 */
export function LiveOpsOverview({
  event,
  liveOps,
  metrics,
  busy,
  stage,
  today,
  onReload,
}: {
  event: PrismEvent;
  liveOps: PrismLiveOps | null;
  metrics: LiveOpsVm["metrics"];
  busy: boolean;
  stage: LiveDeskStage;
  today: string;
  onReload: () => Promise<void>;
}) {
  if (stage === "before") return <LiveDeskBefore event={event} today={today} />;
  if (stage === "after") return <LiveDeskAfter event={event} liveOps={liveOps} metrics={metrics} />;
  return <LiveDeskDay event={event} liveOps={liveOps} metrics={metrics} busy={busy} onReload={onReload} />;
}

function LiveDeskBefore({ event, today }: { event: PrismEvent; today: string }) {
  const days = Math.max(1, daysBetween(today, event.eventDate));
  return (
    <PrismHero
      label="Live desk"
      title={`Opens on ${formatPortalDate(event.eventDate)}`}
      meta={`${event.clientName} · check coordinators, supplier arrivals and the run sheet before the day.`}
      figure={{ value: String(days), label: days === 1 ? "day to go" : "days to go" }}
    />
  );
}

function LiveDeskAfter({ event, liveOps, metrics }: { event: PrismEvent; liveOps: PrismLiveOps | null; metrics: LiveOpsVm["metrics"] }) {
  const meta = [`${liveOps?.guestAttendanceCount ?? 0} guests checked in`, `${metrics.completedTasks} tasks done`, metrics.openIssues ? `${metrics.openIssues} issues still open` : "no open issues"].join(" · ");
  return (
    <PrismHero label={`Ended ${formatPortalDate(event.eventDate)}`} title="How the day went" meta={meta}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-ink-foreground/70">Live entry is closed; the record below is kept for post-event.</p>
        <Link href={`/dashboard/events/${encodeURIComponent(event.id)}/closure`} className="rounded-md bg-ink-foreground px-3 py-2 text-sm font-semibold text-ink hover:opacity-90">Go to closure</Link>
      </div>
    </PrismHero>
  );
}

/** "3 of 5" when there is an expected count to measure against, else just the count. */
const ofExpected = (count: number, expected: number) => (expected ? `${count} of ${expected}` : String(count));

function liveCounts(liveOps: PrismLiveOps | null, metrics: LiveOpsVm["metrics"]): Array<{ label: string; value: string; danger?: boolean }> {
  return [
    { label: "Guests checked in", value: ofExpected(liveOps?.guestAttendanceCount ?? 0, liveOps?.briefing?.guestCount ?? 0) },
    { label: "Suppliers verified", value: ofExpected(metrics.verifiedSuppliers, liveOps?.supplierStatuses.length ?? 0) },
    { label: "Coordinators on site", value: ofExpected(metrics.presentCoordinators, liveOps?.coordinatorAssignments.length ?? 0) },
    { label: "Tasks done", value: String(metrics.completedTasks) },
    { label: "Open issues", value: String(metrics.openIssues), danger: metrics.openIssues > 0 },
  ];
}

/** What is on now and what is next on the run sheet, for the hero's label, meta and countdown. */
function runHeroCopy(event: PrismEvent, run: ReturnType<typeof liveNowNext>) {
  const { now, next, minutesToNext } = run;
  const nextLine = next ? `Next: ${next.title} at ${formatPortalTime(next.startAt)}${next.location ? ` · ${next.location}` : ""}` : null;
  return {
    label: now ? `Now · until ${formatPortalTime(now.endAt)}` : `Live now · ${event.clientName}`,
    title: now?.title ?? event.eventName,
    meta: nextLine ?? (now ? event.eventName : formatPortalDate(event.eventDate)),
    figure: minutesToNext !== null && minutesToNext <= 180 ? { value: `${minutesToNext} min`, label: `to ${next?.title ?? "next"}` } : undefined,
  };
}

function LiveDeskDay({ event, liveOps, metrics, busy, onReload }: { event: PrismEvent; liveOps: PrismLiveOps | null; metrics: LiveOpsVm["metrics"]; busy: boolean; onReload: () => Promise<void> }) {
  const copy = runHeroCopy(event, liveNowNext(liveOps?.schedule, liveOps?.timer, new Date().toISOString()));
  return (
    <PrismHero label={copy.label} title={copy.title} meta={copy.meta} figure={copy.figure}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <dl aria-label="Live counts" className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-5">
          {liveCounts(liveOps, metrics).map((stat) => (
            <div key={stat.label}>
              <dt className="text-xs text-ink-foreground/70">{stat.label}</dt>
              <dd className={cx("text-xl font-semibold tabular-nums", stat.danger ? "text-danger" : "text-ink-foreground")}>{stat.value}</dd>
            </div>
          ))}
        </dl>
        <button type="button" disabled={busy} onClick={onReload} className="inline-flex h-10 items-center gap-2 rounded-md border border-ink-foreground/20 px-3 text-sm font-semibold text-ink-foreground disabled:opacity-60">
          <RefreshCw className="size-4" aria-hidden /> Refresh
        </button>
      </div>
    </PrismHero>
  );
}

function LiveOpsStatusFeed({ feed }: { feed: PrismEventDayStatusFeed }) {
  return (
    <div>
      <p className="text-xs leading-5 text-muted-foreground">
        Role-safe operational signals for event day. Finance, audit trail exports, and private supplier reviews stay in their PMCM-only workspaces.
      </p>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {feed.items.slice(0, 8).map((item) => (
          <div key={`${item.type}-${item.id}`} className="min-w-[240px] rounded-md border border-border bg-background p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="line-clamp-2 font-semibold">{item.title}</p>
              <Pill value={item.slaStatus ?? item.verificationStatus ?? item.status} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{label(item.type)} · {label(item.role ?? item.status)}</p>
            {item.escalationLevel && item.escalationLevel !== "none" ? (
              <div className="mt-2"><Pill value={item.escalationLevel} /></div>
            ) : null}
          </div>
        ))}
        {feed.items.length === 0 ? <LiveOpsEmpty label="No role-safe live signals yet." /> : null}
      </div>
    </div>
  );
}

export function LiveOpsDesk({
  eventId,
  liveOps,
  statusFeed,
  coordinators,
  busy,
  readOnly,
  beforeDay = false,
  vm,
  onUpdateTask,
  onEscalateTask,
  onUpdateIssue,
  onEscalateIssue,
  onUpdateCoordinatorAttendance,
  onReplaceCoordinator,
  onLoadCoordinatorSuggestions,
  onVerifySupplierStatus,
  onDecideTaskReassignment,
}: {
  eventId: string;
  liveOps: PrismLiveOps;
  statusFeed: PrismEventDayStatusFeed | null;
  coordinators: PrismCoordinator[];
  busy: boolean;
  /** The event date has passed: entry tools are hidden and the desk keeps its history. */
  readOnly: boolean;
  /** The event day has not come: issues and tasks fold away until something is logged. */
  beforeDay?: boolean;
  vm: LiveOpsVm;
  onUpdateTask: (taskId: string, input: UpdateEventDayTaskInput) => Promise<void>;
  onEscalateTask: (taskId: string, input: EscalateEventDayTaskInput) => Promise<void>;
  onUpdateIssue: (issueId: string, input: UpdateUrgentIssueInput) => Promise<void>;
  onEscalateIssue: (issueId: string, input: EscalateLiveOpsInput) => Promise<void>;
  onUpdateCoordinatorAttendance: (assignmentId: string, input: UpdateCoordinatorAttendanceInput) => Promise<void>;
  onReplaceCoordinator: (assignmentId: string, input: ReplaceCoordinatorAssignmentInput) => Promise<void>;
  onLoadCoordinatorSuggestions: (role: CoordinatorRole, skills: string[]) => Promise<PrismCoordinatorSuggestion[]>;
  onVerifySupplierStatus: (requestId: string, input: VerifySupplierStatusInput) => Promise<void>;
  onDecideTaskReassignment: (requestId: string, input: DecideEventTaskReassignmentInput) => Promise<void>;
}) {
  const issuesAndTasks = (
    <>
      <LiveOpsIssuesPanel liveOps={liveOps} busy={busy} readOnly={readOnly} vm={vm} onUpdateIssue={onUpdateIssue} onEscalateIssue={onEscalateIssue} />
      <LiveOpsTasksPanel liveOps={liveOps} busy={busy} readOnly={readOnly} vm={vm} onUpdateTask={onUpdateTask} onEscalateTask={onEscalateTask} />
    </>
  );
  const quietBefore = beforeDay && liveOps.urgentIssues.length + liveOps.tasks.length === 0;
  return (
    <>
      {quietBefore ? (
        <>
          <LiveOpsScheduleBlock eventId={eventId} liveOps={liveOps} readOnly={readOnly} />
          <Disclosure title="Issues and tasks" summary="Nothing logged yet"><div className="space-y-4">{issuesAndTasks}</div></Disclosure>
        </>
      ) : (
        // On the day the run sheet and what needs handling sit side by side, so neither scrolls the other away.
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="min-w-0"><LiveOpsScheduleBlock eventId={eventId} liveOps={liveOps} readOnly={readOnly} /></div>
          <div className="grid min-w-0 gap-4">
            {issuesAndTasks}
            {readOnly ? null : <ReassignmentReviewPanel liveOps={liveOps} busy={busy} onDecide={onDecideTaskReassignment} />}
          </div>
        </div>
      )}
      {quietBefore && !readOnly ? <ReassignmentReviewPanel liveOps={liveOps} busy={busy} onDecide={onDecideTaskReassignment} /> : null}

      <LiveOpsSetupDisclosure
        liveOps={liveOps}
        coordinators={coordinators}
        busy={busy}
        readOnly={readOnly}
        onVerifySupplierStatus={onVerifySupplierStatus}
        onUpdateCoordinatorAttendance={onUpdateCoordinatorAttendance}
        onReplaceCoordinator={onReplaceCoordinator}
        onLoadCoordinatorSuggestions={onLoadCoordinatorSuggestions}
      />

      {readOnly ? null : (
        <Disclosure title="Schedule and reports">
          <LiveOpsScheduleDesk eventId={eventId} assignments={liveOps.coordinatorAssignments} canStartEventDay canManageSchedule canReplyToReports canSubmitReports={false} />
        </Disclosure>
      )}

      {statusFeed ? (
        <Disclosure title="Live signals" summary={`${statusFeed.items.length} signals`}>
          <LiveOpsStatusFeed feed={statusFeed} />
        </Disclosure>
      ) : null}

      <Disclosure title="Onsite log" summary={`${liveOps.eventDayLogs.length} entries`}>
        <div className="grid gap-3 md:grid-cols-2">
          {liveOps.eventDayLogs.length === 0 ? <LiveOpsEmpty label="No onsite log entries yet." /> : null}
          {liveOps.eventDayLogs.map((entry) => (
            <div key={entry.id} className="rounded-md border border-border bg-background p-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold">{entry.message}</p>
                <Pill value={entry.actionType} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{entry.actor} · {formatPortalDateTime(entry.createdAt)}</p>
            </div>
          ))}
        </div>
      </Disclosure>
    </>
  );
}

function LiveOpsScheduleBlock({ eventId, liveOps, readOnly }: { eventId: string; liveOps: PrismLiveOps; readOnly: boolean }) {
  const schedule = liveOps.schedule;
  if (!schedule) return null;
  // Without an authored run sheet there is nothing to run: one line says where to author it, and nothing after the day.
  if (!schedule.authored) {
    return readOnly ? null : (
      <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">No run sheet yet. Author it under Schedule and reports below.</p>
    );
  }
  return (
    <div className="space-y-3">
      {readOnly ? null : <LiveOpsControlSurface eventId={eventId} schedule={schedule} timer={liveOps.timer} />}
      <Link href={eventRunSheetHref(eventId)} className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-semibold no-underline">
        Open printable run sheet
      </Link>
    </div>
  );
}

function LiveOpsSetupDisclosure({
  liveOps,
  coordinators,
  busy,
  readOnly,
  onVerifySupplierStatus,
  onUpdateCoordinatorAttendance,
  onReplaceCoordinator,
  onLoadCoordinatorSuggestions,
}: {
  liveOps: PrismLiveOps;
  coordinators: PrismCoordinator[];
  busy: boolean;
  readOnly: boolean;
  onVerifySupplierStatus: (requestId: string, input: VerifySupplierStatusInput) => Promise<void>;
  onUpdateCoordinatorAttendance: (assignmentId: string, input: UpdateCoordinatorAttendanceInput) => Promise<void>;
  onReplaceCoordinator: (assignmentId: string, input: ReplaceCoordinatorAssignmentInput) => Promise<void>;
  onLoadCoordinatorSuggestions: (role: CoordinatorRole, skills: string[]) => Promise<PrismCoordinatorSuggestion[]>;
}) {
  return (
    <Disclosure title="Attendance, supplier setup and clearance" summary={`${liveOps.coordinatorAssignments.length} coordinators · ${liveOps.supplierStatuses.length} suppliers · ${(liveOps.clearanceLogs ?? []).length} returns and clearance`}>
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h3 className="text-base font-semibold">Supplier setup</h3>
          <p className="text-xs text-muted-foreground">Self-reported status and PMCM verification.</p>
          <div className="mt-3 space-y-3">
            {liveOps.supplierStatuses.length === 0 ? <LiveOpsEmpty label="No supplier onsite statuses yet." /> : null}
            {liveOps.supplierStatuses.map((request) => (
              <SupplierRow
                key={request.id}
                request={request}
                busy={busy}
                readOnly={readOnly}
                onVerify={() => onVerifySupplierStatus(request.id, { verificationStatus: "verified", notes: "PMCM/coordinator verified setup on site." })}
                onDispute={() => onVerifySupplierStatus(request.id, { verificationStatus: "disputed", notes: "Setup needs PMCM follow-up." })}
              />
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-base font-semibold">Coordinator attendance</h3>
          <p className="text-xs text-muted-foreground">Present, late, absent, or replaced.</p>
          <div className="mt-3 space-y-3">
            {liveOps.coordinatorAssignments.length === 0 ? <LiveOpsEmpty label="No coordinator assignments yet." /> : null}
            {liveOps.coordinatorAssignments.map((assignment) => (
              <CoordinatorRow
                key={assignment.id}
                assignment={assignment}
                coordinators={coordinators}
                busy={busy}
                readOnly={readOnly}
                onLoadSuggestions={onLoadCoordinatorSuggestions}
                onStatus={(status) => onUpdateCoordinatorAttendance(assignment.id, { status, notes: status === "late" ? "Marked late from live desk." : "" })}
                onReplace={(input) => onReplaceCoordinator(assignment.id, input)}
              />
            ))}
          </div>
        </div>
      </section>
      <ClearanceLogList logs={liveOps.clearanceLogs ?? []} />
    </Disclosure>
  );
}

const CLEARANCE_STATUS_TEXT: Record<PrismEventClearanceLog["status"], string> = {
  returned: "Returned", missing: "Missing", damaged: "Damaged", cleared: "Cleared", needs_follow_up: "Needs follow-up",
};

/** UAT 10.4: asset returns and venue clearance the ingress and egress staff logged, with who handled each and when. */
function ClearanceLogList({ logs }: { logs: PrismEventClearanceLog[] }) {
  return (
    <section className="mt-5">
      <h3 className="text-base font-semibold">Asset returns and venue clearance</h3>
      <p className="text-xs text-muted-foreground">Logged at egress by the ingress and egress staff or the operator.</p>
      <div className="mt-3 space-y-2">
        {logs.length === 0 ? <LiveOpsEmpty label="Nothing logged yet." /> : null}
        {logs.map((log) => (
          <div key={log.id} className="rounded-md border border-border bg-background p-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-semibold">{log.item}{log.belongsTo ? <span className="font-normal text-muted-foreground"> · {log.belongsTo}</span> : null}</p>
              <Pill value={CLEARANCE_STATUS_TEXT[log.status] ?? log.status} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {log.kind === "asset_return" ? "Asset return" : "Venue clearance"} · handled by {log.handledBy}{log.handledByRole ? ` (${log.handledByRole})` : ""} · {formatPortalDateTime(log.createdAt)}
            </p>
            {log.notes ? <p className="mt-1 text-xs text-muted-foreground">{log.notes}</p> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

export function ReassignmentReviewPanel({
  liveOps,
  busy,
  onDecide,
}: {
  liveOps: PrismLiveOps;
  busy: boolean;
  onDecide: (requestId: string, input: DecideEventTaskReassignmentInput) => Promise<void>;
}) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const pending = (liveOps.taskReassignmentRequests ?? []).filter((request) => request.status === "pending");
  if (pending.length === 0) return null;

  function decide(request: PrismEventTaskReassignmentRequest, decision: "approved" | "rejected") {
    setError(null);
    try {
      const input = parseContract(decideEventTaskReassignmentSchema, { decision, reason: reasons[request.id] }, "Task reassignment decision");
      void onDecide(request.id, input);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to record this decision.");
    }
  }

  const taskTitle = (taskId: string) => liveOps.tasks.find((task) => task.id === taskId)?.title ?? taskId;

  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <Header title="Task reassignment requests" count={pending.length} />
      <div className="mt-4 space-y-3">
        {pending.map((request) => (
          <div key={request.id} className="border-t border-border pt-4">
            <p className="font-semibold">{request.fromOwnerRole} → {request.toOwnerRole}{request.toOwnerName ? ` (${request.toOwnerName})` : ""}</p>
            <p className="mt-1 text-sm text-muted-foreground">Task: {taskTitle(request.taskId)}. Requested by {request.requestedBy}. {request.reason}</p>
            <label className="mt-3 grid gap-1 text-xs font-semibold text-muted-foreground">Decision note
              <textarea value={reasons[request.id] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [request.id]: event.target.value }))} rows={2} className="rounded-md border border-border bg-white px-3 py-2 text-sm text-foreground" placeholder="Required when rejecting" />
            </label>
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={busy} onClick={() => decide(request, "approved")} className="h-9 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-60">Approve</button>
              <button type="button" disabled={busy || !(reasons[request.id] ?? "").trim()} onClick={() => decide(request, "rejected")} className="h-9 rounded-md border border-border px-3 text-sm font-semibold disabled:opacity-60">Reject</button>
            </div>
          </div>
        ))}
      </div>
      {error ? <p role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-xs font-semibold text-danger">{error}</p> : null}
    </section>
  );
}

function LiveOpsIssuesPanel({
  liveOps,
  busy,
  readOnly,
  vm,
  onUpdateIssue,
  onEscalateIssue,
}: {
  liveOps: PrismLiveOps;
  busy: boolean;
  readOnly: boolean;
  vm: LiveOpsVm;
  onUpdateIssue: (issueId: string, input: UpdateUrgentIssueInput) => Promise<void>;
  onEscalateIssue: (issueId: string, input: EscalateLiveOpsInput) => Promise<void>;
}) {
  const issues = orderLiveOpsIssuesForDesk(liveOps.urgentIssues);
  const openCount = issues.filter(isOpenLiveOpsIssue).length;
  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-5" aria-label="Urgent issues">
      <Header
        title="Urgent issues"
        count={openCount}
        action={readOnly ? null : <FormToggle open={vm.issueFormOpen} controls="live-ops-issue-form" label="Log issue" onToggle={vm.toggleIssueForm} />}
      />
      <div className="mt-3 space-y-3">
        {issues.length === 0 ? <LiveOpsEmpty label="No urgent issues open." /> : null}
        {issues.map((issue) => (
          <IssueRow
            key={issue.id}
            issue={issue}
            busy={busy}
            readOnly={readOnly}
            onResolve={(resolution) => onUpdateIssue(issue.id, { status: "resolved", resolution })}
            onEscalate={() =>
              onEscalateIssue(issue.id, {
                escalationLevel: issue.severity === "critical" ? "critical" : "pmcm",
                notes: `Escalated from PMCM live desk: ${issue.title}`,
                ownerRole: issue.ownerRole || vm.issueOwnerRole,
              })
            }
          />
        ))}
      </div>
      <div id="live-ops-issue-form" hidden={readOnly || !vm.issueFormOpen} className="border-t border-border pt-3 mt-4 grid gap-3">
        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Issue title</span>
          <input value={vm.issueTitle} onChange={(event) => vm.setIssueTitle(event.target.value)} placeholder="Supplier late, walk-in queue, program blocker" className="h-11 rounded-md border border-border bg-white px-3 text-sm" />
        </label>
        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Issue description</span>
          <textarea value={vm.issueDescription} onChange={(event) => vm.setIssueDescription(event.target.value)} placeholder="What happened, and what needs attention?" rows={3} className="rounded-md border border-border bg-white px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Affected area</span>
          <input value={vm.issueAffectedArea} onChange={(event) => vm.setIssueAffectedArea(event.target.value)} placeholder="Registration, stage, ingress, or guest services" className="h-11 rounded-md border border-border bg-white px-3 text-sm" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Severity</span>
            <Select value={vm.issueSeverity} onValueChange={(value) => vm.setIssueSeverity(value as typeof vm.issueSeverity)}>
              <SelectTrigger className="h-11 w-full min-w-0 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Owner role</span>
            <Select value={vm.issueOwnerRole} onValueChange={vm.setIssueOwnerRole}>
              <SelectTrigger className="h-11 w-full min-w-0 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COORDINATOR_ROLES.map((role) => <SelectItem key={role} value={role}>{coordinatorRoleLabel(role)}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
        </div>
        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">SLA due time</span>
          <DateTimePicker value={vm.issueSlaDueAt} onValueChange={(next) => vm.setIssueSlaDueAt(next)} />
        </label>
        <p className="text-xs leading-5 text-muted-foreground">
          Urgent issues are operational blockers. Escalation notifies PMCM/operator context; it does not expose finance, audit, or private supplier review data.
        </p>
        <button type="button" disabled={busy || !vm.issueTitle.trim()} onClick={() => void vm.createIssue()} className="h-11 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          Open urgent issue
        </button>
      </div>
    </section>
  );
}

function LiveOpsTasksPanel({
  liveOps,
  busy,
  readOnly,
  vm,
  onUpdateTask,
  onEscalateTask,
}: {
  liveOps: PrismLiveOps;
  busy: boolean;
  readOnly: boolean;
  vm: LiveOpsVm;
  onUpdateTask: (taskId: string, input: UpdateEventDayTaskInput) => Promise<void>;
  onEscalateTask: (taskId: string, input: EscalateEventDayTaskInput) => Promise<void>;
}) {
  useEventDayTaskTarget();
  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-5" aria-label="Onsite tasks">
      <Header
        title="Onsite tasks"
        count={liveOps.tasks.filter((task) => task.status !== "done").length}
        action={readOnly ? null : <FormToggle open={vm.taskFormOpen} controls="live-ops-task-form" label="Add task" onToggle={vm.toggleTaskForm} quiet />}
      />
      <div className="mt-3 space-y-3">
        {liveOps.tasks.length === 0 ? <LiveOpsEmpty label="No onsite tasks yet." /> : null}
        {liveOps.tasks.map((task) => (
          <div key={task.id} id={`event-day-task-${task.id}`} className="scroll-mt-6">
            <TaskRow
              task={task}
              busy={busy}
              readOnly={readOnly}
              vm={vm}
              onProgress={() => onUpdateTask(task.id, { status: "in_progress" })}
              onDone={() => onUpdateTask(task.id, { status: "done", notes: "Completed from live desk." })}
              onEscalate={() =>
                onEscalateTask(task.id, {
                  escalationLevel: task.priority === "critical" ? "critical" : "pmcm",
                  notes: `Escalated from PMCM live desk: ${task.title}`,
                  ownerName: task.ownerName || undefined,
                })
              }
            />
          </div>
        ))}
      </div>
      <div id="live-ops-task-form" hidden={readOnly || !vm.taskFormOpen} className="border-t border-border pt-3 mt-4 grid gap-3">
        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Task title</span>
          <input value={vm.taskTitle} onChange={(event) => vm.setTaskTitle(event.target.value)} placeholder="Registration dry run, stage cue check, ingress sweep" className="h-11 rounded-md border border-border bg-white px-3 text-sm" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Role</span>
            <Select value={vm.taskRole} onValueChange={vm.setTaskRole}>
              <SelectTrigger className="h-11 w-full min-w-0 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COORDINATOR_ROLES.map((role) => <SelectItem key={role} value={role}>{coordinatorRoleLabel(role)}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Priority</span>
            <Select value={vm.taskPriority} onValueChange={vm.setTaskPriority}>
              <SelectTrigger className="h-11 w-full min-w-0 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>
        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">SLA due time</span>
          <DateTimePicker value={vm.taskSlaDueAt} onValueChange={(next) => vm.setTaskSlaDueAt(next)} />
        </label>
        <button type="button" disabled={busy || !vm.taskTitle.trim()} onClick={() => void vm.createTask()} className="h-11 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          Add task
        </button>
      </div>
    </section>
  );
}

function SupplierRow({ request, busy, readOnly, onVerify, onDispute }: { request: PrismSupplierQuoteRequest; busy: boolean; readOnly: boolean; onVerify: () => Promise<void>; onDispute: () => Promise<void> }) {
  const verification = request.eventDayVerificationStatus ?? request.verificationStatus ?? "self_reported";
  return (
    <div className="rounded-md border border-border bg-background p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{request.supplierName}</p>
          <p className="mt-1 text-sm text-muted-foreground">{request.category} - {label(request.eventDayStatus ?? "not_started")}</p>
          {request.eventDayStatusBy && request.eventDayStatus && request.eventDayStatus !== "not_started" ? (
            <p className="mt-1 text-xs text-muted-foreground">Logged by {request.eventDayStatusBy}{request.eventDayStatusAt ? ` · ${formatPortalTime(request.eventDayStatusAt)}` : ""}</p>
          ) : null}
          {request.eventDayVerifiedBy ? <p className="mt-1 text-xs text-muted-foreground">Verified by {request.eventDayVerifiedBy}</p> : null}
        </div>
        <Pill value={verification} />
      </div>
      {readOnly ? null : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button disabled={busy || verification === "verified"} onClick={onVerify} className="h-10 rounded-md bg-success-soft px-3 text-xs font-semibold text-success disabled:opacity-60">
            Verify on site
          </button>
          <button disabled={busy || verification === "disputed"} onClick={onDispute} className="h-10 rounded-md bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60">
            Dispute setup
          </button>
        </div>
      )}
    </div>
  );
}

type CoordinatorRowVm = ReturnType<typeof useCoordinatorRowViewModel>;

function CoordinatorReplacement({ vm, busy }: { vm: CoordinatorRowVm; busy: boolean }) {
  return vm.attendanceStatus !== "replaced" ? (
        <div className="mt-3 grid gap-2 rounded-md bg-muted/40 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <UserPlus className="size-4 text-attention" />
            Replacement
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            Replacement marks this assignment as replaced, creates a pending assignment for the selected coordinator, and keeps the reason in the live log context.
          </p>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
            <Select value={vm.replacementCoordinatorId || NO_REPLACEMENT} onValueChange={(value) => vm.selectReplacementCoordinator(value === NO_REPLACEMENT ? "" : value)}>
              <SelectTrigger aria-label="Replacement coordinator" className="h-10 w-full min-w-0 bg-white text-xs">
                <SelectValue placeholder="Select coordinator" />
              </SelectTrigger>
              <SelectContent>
                {vm.eligibleCoordinators.map((coordinator) => (
                  <SelectItem key={coordinator.id} value={coordinator.id}>{coordinator.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={vm.replacementRole || NO_REPLACEMENT} onValueChange={(value) => vm.setReplacementRole(value === NO_REPLACEMENT ? "" : value)}>
              <SelectTrigger aria-label="Replacement role" className="h-10 w-full min-w-0 bg-white text-xs">
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                {vm.replacementRoleOptions.map((role) => <SelectItem key={role} value={role}>{coordinatorRoleLabel(role)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <button
            type="button"
            disabled={busy || !vm.replacementRole || vm.suggestionStatus === "loading"}
            onClick={() => void vm.findReplacementSuggestions()}
            className="h-9 rounded-md border border-border bg-background px-3 text-xs font-semibold disabled:opacity-60"
          >
            {vm.suggestionStatus === "loading" ? "Finding replacement matches…" : "Find replacement matches"}
          </button>
          {vm.suggestionStatus === "error" ? <p role="status" className="text-xs text-destructive">Could not load replacement matches. Try again or select a coordinator manually.</p> : null}
          {vm.suggestionStatus === "empty" ? <p role="status" className="text-xs text-muted-foreground">No available skill matches for this role and event date.</p> : null}
          {vm.replacementSuggestions.map((suggestion) => (
            <div key={suggestion.id} className="border-t border-border pt-2">
              <p className="text-xs font-semibold">{suggestion.name} · {suggestion.matchedSkillCount}/{suggestion.requiredSkillCount} skills</p>
              <p className="mt-1 text-xs text-muted-foreground">Matched: {suggestion.matchedSkills.join(", ") || "None"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Missing: {suggestion.missingSkills.join(", ") || "None"}</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => vm.selectReplacementCoordinator(suggestion.id)}
                className="mt-2 h-8 rounded-md border border-border px-3 text-xs font-semibold disabled:opacity-60"
              >
                Use {suggestion.name}
              </button>
            </div>
          ))}
          <input
            aria-label="Replacement reason"
            value={vm.replacementReason}
            onChange={(event) => vm.setReplacementReason(event.target.value)}
            placeholder="Replacement reason required for live log"
            className="h-10 rounded-md border border-border bg-white px-2 text-xs"
          />
          <button disabled={busy || !vm.canReplace} onClick={vm.replace} className="h-10 rounded-md bg-ink px-3 text-xs font-semibold text-ink-foreground disabled:opacity-60">
            Replace coordinator
          </button>
        </div>
      ) : (
        <div className="mt-3 rounded-md border border-border bg-white p-3 text-xs leading-5 text-muted-foreground">
          Replacement recorded. This row is retained as operational context; the replacement coordinator receives a pending assignment.
        </div>
      );
}

function CoordinatorRow({
  assignment,
  coordinators,
  busy,
  readOnly,
  onStatus,
  onReplace,
  onLoadSuggestions,
}: {
  assignment: PrismCoordinatorAssignment;
  coordinators: PrismCoordinator[];
  busy: boolean;
  readOnly: boolean;
  onStatus: (status: "present" | "late" | "absent" | "replaced") => Promise<void>;
  onReplace: (input: ReplaceCoordinatorAssignmentInput) => Promise<void>;
  onLoadSuggestions: (role: CoordinatorRole, skills: string[]) => Promise<PrismCoordinatorSuggestion[]>;
}) {
  const vm = useCoordinatorRowViewModel({ assignment, coordinators, busy, onReplace, onLoadSuggestions });

  return (
    <div className="rounded-md border border-border bg-background p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{assignment.coordinatorName}</p>
          <p className="mt-1 text-sm text-muted-foreground">{coordinatorRoleLabel(assignment.role)} - {label(assignment.status)}</p>
          {assignment.replacementReason ? <p className="mt-1 text-xs text-muted-foreground">Replacement: {assignment.replacementReason}</p> : null}
          {assignment.attendanceMarkedBy && assignment.attendanceMarkedAt ? (
            <p className="mt-1 text-xs text-muted-foreground">Attendance marked by {assignment.attendanceMarkedBy} · {formatPortalTime(assignment.attendanceMarkedAt)}</p>
          ) : null}
        </div>
        <Pill value={vm.attendanceStatus} />
      </div>
      {readOnly ? null : <CoordinatorAttendanceButtons status={vm.attendanceStatus} busy={busy} onStatus={onStatus} />}
      {readOnly ? null : <CoordinatorReplacement vm={vm} busy={busy} />}
    </div>
  );
}

function IssueRow({
  issue,
  busy,
  readOnly,
  onResolve,
  onEscalate,
}: {
  issue: PrismUrgentIssue;
  busy: boolean;
  readOnly: boolean;
  onResolve: (resolution: string) => Promise<void>;
  onEscalate: () => Promise<void>;
}) {
  return (
    <div className="rounded-md border border-border bg-background p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{issue.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{issue.ownerRole || "Unassigned"} - {issue.description || "No description"}</p>
          <p className="mt-1 text-xs text-muted-foreground"><span className="font-semibold text-foreground">Affected area:</span> {issue.affectedArea || "Not specified"}</p>
          <SlaLine slaStatus={issue.slaStatus} slaDueAt={issue.slaDueAt} escalationLevel={issue.escalationLevel} escalatedBy={issue.escalatedBy} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Pill value={issue.severity} />
          <Pill value={issue.status} />
        </div>
      </div>
      {issue.status !== "resolved" && !readOnly ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <ResolveIssueControl busy={busy} onResolve={onResolve} />
          <button disabled={busy} onClick={onEscalate} className="inline-flex h-10 items-center gap-1 rounded-md bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60">
            <BellRing className="size-3.5" /> Escalate to PMCM
          </button>
        </div>
      ) : null}
    </div>
  );
}

const SMALL_BUTTON = "h-8 rounded-md px-2.5 text-xs font-semibold disabled:opacity-60";

/** What the task is, who has it, where it stands, and its deadline. */
function TaskSummary({ task }: { task: PrismEventDayTask }) {
  return (
    <>
      <p className={`text-sm font-semibold ${task.status === "done" ? "text-muted-foreground line-through" : "text-foreground"}`}>{task.title}</p>
      <p className="text-xs text-muted-foreground">{coordinatorRoleLabel(task.assignedRole)} · {task.ownerName || "No owner named"} · {label(task.status)}</p>
      <SlaLine slaStatus={task.slaStatus} slaDueAt={task.slaDueAt} escalationLevel={task.escalationLevel} escalatedBy={task.escalatedBy} />
    </>
  );
}

/** The box that ticks a task done; it stays off while the task is blocked. */
function TaskDoneBox({ task, disabled, onDone }: { task: PrismEventDayTask; disabled: boolean; onDone: () => Promise<void> }) {
  const done = task.status === "done";
  return (
    <button
      type="button"
      aria-label={done ? `${task.title} is done` : `Mark ${task.title} done`}
      aria-pressed={done}
      disabled={disabled || done || task.status === "blocked"}
      onClick={onDone}
      className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-2 ${done ? "border-success bg-success text-white" : "border-muted-foreground/40 bg-card hover:border-success"} disabled:cursor-default`}
    >
      {done ? <Check className="size-3.5" aria-hidden /> : null}
    </button>
  );
}

/** Behind More: block the task (unless it already is) or escalate it. */
function TaskMoreActions({ task, busy, vm, onEscalate }: { task: PrismEventDayTask; busy: boolean; vm: LiveOpsVm; onEscalate: () => Promise<void> }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {task.status === "blocked" ? null : (
        <button type="button" disabled={busy || vm.blockingTaskId === task.id} onClick={() => vm.startBlockTask(task.id)} className={`${SMALL_BUTTON} bg-danger-soft text-danger`}>Mark blocked</button>
      )}
      <button type="button" disabled={busy} onClick={onEscalate} className={`${SMALL_BUTTON} inline-flex items-center gap-1 bg-danger-soft text-danger`}><BellRing className="size-3.5" aria-hidden />Escalate task</button>
    </div>
  );
}

/** The task's one next step: unblock a blocked task, or start one not yet started. */
function TaskNextStep({ task, busy, vm, onProgress }: { task: PrismEventDayTask; busy: boolean; vm: LiveOpsVm; onProgress: () => Promise<void> }) {
  if (task.status === "blocked") return <button type="button" disabled={busy} onClick={() => vm.unblockTask(task.id)} className={`${SMALL_BUTTON} bg-success-soft text-success`}>Unblock</button>;
  if (task.status === "in_progress") return null;
  return <button type="button" disabled={busy} onClick={onProgress} className={`${SMALL_BUTTON} border border-border bg-card text-foreground hover:bg-muted`}>Start</button>;
}

/**
 * One onsite task as a compact row: a box to tick it done, what it is and who has it, and one next step (start it,
 * or unblock it). Blocking and escalating sit behind More, so the list reads as tasks rather than rows of buttons.
 */
function TaskRow({
  task,
  busy,
  readOnly,
  vm,
  onProgress,
  onDone,
  onEscalate,
}: {
  task: PrismEventDayTask;
  busy: boolean;
  readOnly: boolean;
  vm: LiveOpsVm;
  onProgress: () => Promise<void>;
  onDone: () => Promise<void>;
  onEscalate: () => Promise<void>;
}) {
  const [more, setMore] = useState(false);
  const done = task.status === "done";
  const editable = !readOnly && !done;
  return (
    <div className="flex items-start gap-3 border-b border-border py-3 last:border-b-0">
      <TaskDoneBox task={task} disabled={readOnly || busy} onDone={onDone} />
      <div className="min-w-0 flex-1">
        <TaskSummary task={task} />
        {task.status === "blocked" ? <TaskBlockerNotice task={task} /> : null}
        {editable && more ? <TaskMoreActions task={task} busy={busy} vm={vm} onEscalate={onEscalate} /> : null}
        {!readOnly && vm.blockingTaskId === task.id ? <BlockReasonForm busy={busy} vm={vm} /> : null}
      </div>
      {editable ? (
        <div className="flex shrink-0 items-center gap-1">
          <TaskNextStep task={task} busy={busy} vm={vm} onProgress={onProgress} />
          <button type="button" aria-label="More actions" aria-expanded={more} onClick={() => setMore((value) => !value)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted">
            <Ellipsis className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function TaskBlockerNotice({ task }: { task: PrismEventDayTask }) {
  return (
    <div className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-danger">
      <p className="font-semibold">Blocker: {task.blockedReason}</p>
      <p className="mt-1 text-xs">
        Blocked by {task.blockedBy}{task.blockedAt ? ` - ${formatPortalDateTime(task.blockedAt)}` : ""}
      </p>
    </div>
  );
}

function BlockReasonForm({ busy, vm }: { busy: boolean; vm: LiveOpsVm }) {
  return (
    <form
      className="mt-3 grid gap-2 rounded-md border border-border bg-card p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void vm.confirmBlockTask();
      }}
    >
      <label className="grid gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Blocker reason</span>
        <input
          value={vm.blockReason}
          onChange={(event) => vm.setBlockReason(event.target.value)}
          maxLength={500}
          placeholder="What is stopping this task?"
          className="h-11 rounded-md border border-border bg-white px-3 text-sm"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !vm.blockReason.trim()} className="h-10 rounded-md bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60">
          Confirm blocked
        </button>
        <button type="button" disabled={busy} onClick={vm.cancelBlockTask} className="h-10 rounded-md bg-muted px-3 text-xs font-semibold text-muted-foreground disabled:opacity-60">
          Cancel
        </button>
      </div>
    </form>
  );
}

function SlaLine({
  slaStatus,
  slaDueAt,
  escalationLevel,
  escalatedBy,
}: {
  slaStatus?: string | null;
  slaDueAt?: string | null;
  escalationLevel?: string | null;
  escalatedBy?: string | null;
}) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Pill value={slaStatus ?? "on_track"} />
      {slaDueAt ? <span className="tabular-nums">Due {formatPortalDateTime(slaDueAt)}</span> : null}
      {escalationLevel && escalationLevel !== "none" ? <Pill value={escalationLevel} /> : null}
      {escalatedBy ? <span>by {escalatedBy}</span> : null}
    </div>
  );
}

function CoordinatorAttendanceButtons({ status, busy, onStatus }: {
  status: string;
  busy: boolean;
  onStatus: (status: "present" | "late" | "absent" | "replaced") => Promise<void>;
}) {
  return (
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={busy || status === "present"} onClick={() => onStatus("present")} className="h-10 rounded-md bg-success-soft px-3 text-xs font-semibold text-success disabled:opacity-60">Present</button>
        <button disabled={busy || status === "late"} onClick={() => onStatus("late")} className="h-10 rounded-md bg-attention-soft px-3 text-xs font-semibold text-attention disabled:opacity-60">Late</button>
        <button disabled={busy || status === "absent"} onClick={() => onStatus("absent")} className="h-10 rounded-md bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60">Absent</button>
      </div>
  );
}
