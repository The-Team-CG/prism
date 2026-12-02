"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, CircleCheck, Clock, Loader, MoreHorizontal, Radio } from "lucide-react";
import type { PrismCoordinatorRoleView } from "@prism/types";
import { coordinatorRoleLabel } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@prism/ui/components/dropdown-menu";
import { formatPortalDateTime, formatPortalTime } from "@prism/ui/format-date";
import { cn } from "@/app/components/ui/utils";
import { label } from "@/features/pmcm-kit";
import { EventDayCopilotPanel } from "@/features/ai-advisory/views/live-assist-panels";
import { canTakeIssue, coordinatorWork, isMyIssue, isOpenIssue, issueTone, lateLabel, minutesLate, taskDue, taskTone, type ShiftTone } from "../../model/coordinator-shift";
import { canCoordinatorUpdateTask, isCoordinatorsOwnTask } from "../../model/coordinators-desk-rules";
import { canCheckSuppliers, CoordinatorBlockForm, CoordinatorClearanceLog, ReassignTaskDialog, TeamAttendance, type CoordinatorOperatorActionsModel, type CoordinatorReassignmentModel, type CoordinatorTaskActionsModel } from "./coordinator-operator-sections";
import { FORM_ALERT } from "./coordinator-view-primitives";

type Task = PrismCoordinatorRoleView["tasks"][number];
type Issue = PrismCoordinatorRoleView["urgentIssues"][number];
type Tab = "mine" | "team" | "done";

const TILE: Record<ShiftTone, string> = { urgent: "bg-danger-soft text-danger", attention: "bg-attention-soft text-attention", neutral: "bg-muted text-muted-foreground", done: "bg-success-soft text-success" };

/** The time now, ticking each minute, for "4 h late". */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Who has it (left out on the coordinator's own tasks), where it stands, and its priority when not normal. */
function taskMeta(task: Task, showOwner: boolean): string {
  return [showOwner ? task.ownerName || coordinatorRoleLabel(task.assignedRole) : "Task", task.status === "in_progress" ? "in progress" : null, task.priority && task.priority !== "normal" ? `${label(task.priority)} priority` : null].filter(Boolean).join(" · ");
}

/** When the task is due, said the way it matters now. */
function taskWhen(task: Task, nowMs: number): { text: string; urgent: boolean } | null {
  if (task.status === "done") return task.completedAt ? { text: `Done ${formatPortalTime(task.completedAt, "")}`, urgent: false } : null;
  if (task.status === "blocked") return { text: "Blocked", urgent: true };
  const due = taskDue(task);
  const late = minutesLate(due, nowMs);
  if (late !== null) return { text: lateLabel(late), urgent: true };
  return due ? { text: `Due ${formatPortalTime(due, "")}`, urgent: false } : null;
}

/** The task's one next step. Blocked tasks unblock; finished ones reopen. */
function taskStep(task: Task): { label: string; run: (actions: CoordinatorTaskActionsModel) => void } {
  if (task.status === "blocked") return { label: "Unblock", run: (actions) => actions.unblockTask(task.id) };
  if (task.status === "done") return { label: "Reopen", run: (actions) => actions.updateStatus(task.id, "open") };
  if (task.status === "in_progress") return { label: "Mark done", run: (actions) => actions.updateStatus(task.id, "done") };
  return { label: "Start", run: (actions) => actions.updateStatus(task.id, "in_progress") };
}

/**
 * One task: where it stands and when it is due, its one next step as a button, and Blocked or Reassign in its menu.
 * Blocking opens the ready-made reasons under the task.
 */
function TaskRow({ task, nowMs, filled, canUpdate, canReassign, team, taskActions, onReassign }: {
  task: Task;
  nowMs: number;
  filled: boolean;
  canUpdate: boolean;
  canReassign: boolean;
  /** Someone else's task: the operator's button is Reassign, and the task's own step moves into the menu. */
  team: boolean;
  taskActions: CoordinatorTaskActionsModel;
  onReassign: (task: Task) => void;
}) {
  const [blocking, setBlocking] = useState(false);
  const when = taskWhen(task, nowMs);
  const done = task.status === "done";
  const step = canUpdate ? taskStep(task) : null;
  const reassign = canReassign && !done ? { label: "Reassign", run: () => onReassign(task) } : null;
  const block = canUpdate && !done && task.status !== "blocked" ? { label: "Blocked…", run: () => setBlocking(true) } : null;
  const ownStep = step ? { label: step.label, run: () => step.run(taskActions) } : null;
  const primary = team && reassign ? reassign : ownStep;
  const menu = (team && reassign ? [ownStep, block] : [block, reassign]).filter((item): item is { label: string; run: () => void } => item !== null);
  const Icon = done ? CircleCheck : task.status === "in_progress" ? Loader : Clock;
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
      <span aria-hidden className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg", TILE[taskTone(task)])}><Icon className="size-4" /></span>
      <div className="min-w-0 flex-1 basis-48">
        <p className={cn("text-sm font-semibold", done ? "text-muted-foreground line-through" : "text-foreground")}>{task.title}</p>
        <p className="text-xs text-muted-foreground">{taskMeta(task, team || done)}</p>
        {task.notes ? <p className="mt-1 text-sm text-foreground">{task.notes}</p> : null}
        {task.status === "blocked" ? (
          <p className="mt-1 text-sm text-danger">{task.blockedReason || "Blocked"}<span className="text-xs text-muted-foreground">{task.blockedBy ? ` · ${task.blockedBy}` : ""}{task.blockedAt ? ` · ${formatPortalDateTime(task.blockedAt)}` : ""}</span></p>
        ) : null}
        {blocking ? <CoordinatorBlockForm task={task} taskActions={taskActions} onClose={() => setBlocking(false)} /> : null}
      </div>
      {when ? <span className={cn("mt-2.5 shrink-0 text-xs font-semibold max-sm:hidden", when.urgent ? "text-danger" : "text-muted-foreground")}>{when.text}</span> : null}
      <div className="flex shrink-0 items-center gap-1 max-sm:basis-full max-sm:pl-12">
        {primary ? <Button type="button" size="sm" variant={filled ? "default" : "outline"} className="min-h-10" disabled={taskActions.busy} onClick={primary.run}>{primary.label}</Button> : null}
        {menu.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="icon" variant="ghost" className="size-10" aria-label={`More for ${task.title}`}><MoreHorizontal className="size-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {menu.map((item) => <DropdownMenuItem key={item.label} className="min-h-10" onSelect={item.run}>{item.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </li>
  );
}

function issueStatus(issue: Issue): { status: string; detail?: string } {
  if (!isOpenIssue(issue)) return { status: issue.resolvedAt ? `Resolved ${formatPortalTime(issue.resolvedAt, "")}`.trim() : "Resolved" };
  if (!issue.slaDueAt) return { status: "No deadline" };
  if (issue.slaStatus === "overdue") return { status: "Overdue", detail: `was due ${formatPortalDateTime(issue.slaDueAt)}` };
  return { status: `Due ${formatPortalTime(issue.slaDueAt, "")}`.trim(), detail: formatPortalDateTime(issue.slaDueAt) };
}

type IssueHandling = {
  roleView: PrismCoordinatorRoleView;
  actions: CoordinatorOperatorActionsModel;
};

/** UAT 10.3: the operator resolves an issue only with a note saying what was done. */
function ResolveIssueForm({ issue, actions, onClose }: { issue: Issue; actions: CoordinatorOperatorActionsModel; onClose: () => void }) {
  const [note, setNote] = useState("");
  const resolution = note.trim();
  return (
    <form
      className="mt-2 grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (resolution) void actions.resolveIssue(issue.id, resolution).then(onClose);
      }}
    >
      <label className="grid gap-1 text-xs font-semibold text-foreground">
        Resolution note
        <textarea required autoFocus rows={2} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="What was done, and by whom" className="rounded-md border border-border bg-card px-3 py-2 text-sm font-normal" />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={actions.busy || !resolution}>Resolve issue</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}

/**
 * One issue: how serious, where and who has it, and its deadline. The event day operator resolves it with a note or
 * escalates it to PMCM from the menu; a coordinator can take an open issue in their own role (UAT 10.3).
 */
function IssueRow({ issue, handling }: { issue: Issue; handling?: IssueHandling }) {
  const [resolving, setResolving] = useState(false);
  const tone = issueTone(issue);
  const status = issueStatus(issue);
  const open = isOpenIssue(issue);
  const meta = [`${capitalize(label(issue.severity))} issue`, issue.affectedArea, issue.ownerName || issue.ownerRole || "Unassigned"].filter(Boolean).join(" · ");
  const actions = handling?.actions;
  const operator = Boolean(handling?.roleView.isDesignatedOperator);
  const primary = !handling || !actions || !open
    ? null
    : operator
      ? { label: "Resolve", run: () => setResolving(true) }
      : canTakeIssue(issue, handling.roleView)
        ? { label: "I'm handling this", run: () => void actions.takeIssue(issue.id) }
        : null;
  const Icon = tone === "done" ? CircleCheck : Radio;
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
      <span aria-hidden className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg", TILE[tone])}><Icon className="size-4" /></span>
      <div className="min-w-0 flex-1 basis-48">
        <p className={cn("text-sm font-semibold", open ? "text-foreground" : "text-muted-foreground")}>{issue.title}</p>
        <p className="truncate text-xs text-muted-foreground" title={meta}>{meta}</p>
        {open ? (issue.description ? <p className="mt-1 text-sm text-foreground">{issue.description}</p> : null) : issue.resolution ? <p className="mt-1 text-sm text-foreground">{issue.resolution}</p> : null}
        {resolving && actions ? <ResolveIssueForm issue={issue} actions={actions} onClose={() => setResolving(false)} /> : null}
      </div>
      <span className={cn("mt-2.5 shrink-0 text-xs font-semibold max-sm:hidden", tone === "urgent" ? "text-danger" : "text-muted-foreground")} title={status.detail}>{status.status}</span>
      {primary || (operator && open) ? (
        <div className="flex shrink-0 items-center gap-1 max-sm:basis-full max-sm:pl-12">
          {primary && !resolving ? <Button type="button" size="sm" variant="outline" className="min-h-10" disabled={actions?.busy} onClick={primary.run}>{primary.label}</Button> : null}
          {operator && open && actions ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="icon" variant="ghost" className="size-10" aria-label={`More for ${issue.title}`}><MoreHorizontal className="size-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="min-h-10" onSelect={() => void actions.escalateIssue(issue.id, issue.severity, issue.title)}>Escalate to PMCM</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Group({ id, title, count, children }: { id: string; title: string; count: number; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-border first:border-t-0">
      <h2 id={id} className="flex items-baseline gap-2 px-4 pb-1 pt-4 text-sm font-semibold text-foreground sm:px-5">{title}<span className="text-xs font-normal tabular-nums text-muted-foreground">{count}</span></h2>
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-2 px-4 py-5 text-sm text-muted-foreground sm:px-5"><CheckCircle2 className="size-4 text-success" aria-hidden />{children}</p>;
}

type WorkPageProps = {
  roleView: PrismCoordinatorRoleView;
  taskActions: CoordinatorTaskActionsModel;
  reassignment: CoordinatorReassignmentModel;
  operatorActions: CoordinatorOperatorActionsModel;
  /** Why this coordinator cannot log tasks, when they cannot. */
  taskBlockedReason: string | null;
};

/**
 * Tasks & issues: one list of what the coordinator handles today. Mine has their open issues first, then tasks, with
 * only the first step filled. Team holds the rest of the event's issues and other people's tasks, who's here for the
 * operator and the door staff, and returns and clearance for the ingress and egress staff. Done keeps what finished.
 */
export function CoordinatorWorkPage({ roleView, taskActions, reassignment, operatorActions, taskBlockedReason }: WorkPageProps) {
  const nowMs = useNow();
  const [tab, setTab] = useState<Tab>("mine");
  const [reassigning, setReassigning] = useState<Task | null>(null);
  const operator = Boolean(roleView.isDesignatedOperator);
  const canUpdate = (task: Task) => canCoordinatorUpdateTask(task, roleView);
  const work = coordinatorWork(roleView, (task) => isCoordinatorsOwnTask(task, roleView), (issue) => isMyIssue(issue, roleView));
  const handling = { roleView, actions: operatorActions };
  // Ingress and egress staff sign coordinators in at the door (UAT 9.7) and log returns and clearance (UAT 10.4).
  const doorStaff = !operator && Boolean(roleView.canMarkDelegatedAttendance);
  const clearance = canCheckSuppliers(roleView);
  const showTeam = operator || doorStaff || clearance || work.team.length > 0 || work.teamIssues.length > 0;
  const pending = (roleView.taskReassignmentRequests ?? []).filter((request) => request.status === "pending").length;
  const tabs: Array<{ id: Tab; label: string; count: number }> = [
    { id: "mine", label: "Mine", count: work.issues.length + work.mine.length },
    ...(showTeam ? [{ id: "team" as const, label: "Team", count: work.team.length + work.teamIssues.length }] : []),
    { id: "done", label: "Done", count: work.doneTasks.length + work.resolvedIssues.length },
  ];
  const row = (task: Task, filled: boolean, team = false) => (
    <TaskRow key={task.id} task={task} nowMs={nowMs} filled={filled} canUpdate={canUpdate(task)} canReassign={operator} team={team} taskActions={taskActions} onReassign={setReassigning} />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {taskBlockedReason ? <p role="note" className="rounded-lg bg-attention-soft px-3 py-2 text-sm text-attention">{taskBlockedReason}</p> : null}
      <div role="tablist" aria-label="Tasks and issues" className="inline-flex w-fit gap-1 rounded-lg bg-muted p-1">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
            className={cn("min-h-9 rounded-md px-3 text-sm font-medium", tab === item.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            {item.label} <span className="tabular-nums text-muted-foreground">{item.count}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tabs.find((item) => item.id === tab)?.label} className="overflow-hidden rounded-2xl border border-border bg-card">
        {tab === "mine" ? (
          work.issues.length || work.mine.length ? (
            <>
              {work.issues.length ? <Group id="work-issues" title="Issues" count={work.issues.length}>{work.issues.map((issue) => <IssueRow key={issue.id} issue={issue} handling={handling} />)}</Group> : null}
              {work.mine.length ? <Group id="work-tasks" title="Tasks" count={work.mine.length}>{work.mine.map((task, index) => row(task, index === 0 && task.status !== "blocked"))}</Group> : null}
            </>
          ) : <Empty>Nothing open for you. Report an issue whenever something goes wrong; PMCM sees it straight away.</Empty>
        ) : null}
        {tab === "team" ? (
          <>
            {operator || doorStaff ? <TeamAttendance roleView={roleView} operatorActions={operatorActions} /> : null}
            {work.teamIssues.length ? (
              <Group id="work-team-issues" title="Other issues on the event" count={work.teamIssues.length}>
                {work.teamIssues.map((issue) => <IssueRow key={issue.id} issue={issue} handling={handling} />)}
              </Group>
            ) : null}
            <Group id="work-team" title="Team tasks" count={work.team.length}>
              {work.team.length ? work.team.map((task) => row(task, false, true)) : <li className="px-4 py-4 text-sm text-muted-foreground sm:px-5">No open tasks with the rest of the team.</li>}
            </Group>
            {operator && pending ? <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-5">{pending} reassignment {pending === 1 ? "request waits" : "requests wait"} on PMCM.</p> : null}
            {clearance ? <div className="border-t border-border"><CoordinatorClearanceLog roleView={roleView} actions={operatorActions} /></div> : null}
          </>
        ) : null}
        {tab === "done" ? (
          work.doneTasks.length || work.resolvedIssues.length ? (
            <>
              {work.resolvedIssues.length ? <Group id="done-issues" title="Resolved issues" count={work.resolvedIssues.length}>{work.resolvedIssues.map((issue) => <IssueRow key={issue.id} issue={issue} />)}</Group> : null}
              {work.doneTasks.length ? <Group id="done-tasks" title="Done tasks" count={work.doneTasks.length}>{work.doneTasks.map((task) => row(task, false))}</Group> : null}
            </>
          ) : <p className="px-4 py-5 text-sm text-muted-foreground sm:px-5">Nothing finished yet.</p>
        ) : null}
      </div>
      {tab === "team" && operator ? <EventDayCopilotPanel eventId={roleView.event.id} /> : null}
      {taskActions.error ? <p role="alert" className={FORM_ALERT}>{taskActions.error}</p> : null}
      {reassignment.error ? <p role="alert" className={FORM_ALERT}>{reassignment.error}</p> : null}
      {operatorActions.error ? <p role="alert" className={FORM_ALERT}>{operatorActions.error}</p> : null}
      <ReassignTaskDialog task={reassigning} roleView={roleView} reassignment={reassignment} onClose={() => setReassigning(null)} />
    </div>
  );
}
