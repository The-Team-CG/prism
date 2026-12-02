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

type RowAction = { label: string; run: () => void };

const isAction = (item: RowAction | null): item is RowAction => item !== null;

function RowTile({ tone, icon: Icon }: { tone: ShiftTone; icon: typeof Clock }) {
  return <span aria-hidden className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg", TILE[tone])}><Icon className="size-4" /></span>;
}

/** When the row is due, beside it on wide screens. */
function WhenLabel({ when }: { when: { text: string; urgent: boolean } | null }) {
  if (!when) return null;
  return <span className={cn("mt-2.5 shrink-0 text-xs font-semibold max-sm:hidden", when.urgent ? "text-danger" : "text-muted-foreground")}>{when.text}</span>;
}

/** The row's one button, and the rest in its menu. */
function RowActions({ title, primary, filled = false, busy, menu }: { title: string; primary: RowAction | null; filled?: boolean; busy?: boolean; menu: RowAction[] }) {
  if (!primary && menu.length === 0) return null;
  return (
    <div className="flex shrink-0 items-center gap-1 max-sm:basis-full max-sm:pl-12">
      {primary ? <Button type="button" size="sm" variant={filled ? "default" : "outline"} className="min-h-10" disabled={busy} onClick={primary.run}>{primary.label}</Button> : null}
      {menu.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="icon" variant="ghost" className="size-10" aria-label={`More for ${title}`}><MoreHorizontal className="size-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {menu.map((item) => <DropdownMenuItem key={item.label} className="min-h-10" onSelect={item.run}>{item.label}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

function taskIcon(task: Task) {
  if (task.status === "done") return CircleCheck;
  return task.status === "in_progress" ? Loader : Clock;
}

function taskStepAction(task: Task, canUpdate: boolean, taskActions: CoordinatorTaskActionsModel): RowAction | null {
  if (!canUpdate) return null;
  const step = taskStep(task);
  return { label: step.label, run: () => step.run(taskActions) };
}

function taskBlockAction(task: Task, canUpdate: boolean, onBlock: () => void): RowAction | null {
  return canUpdate && task.status !== "done" && task.status !== "blocked" ? { label: "Blocked…", run: onBlock } : null;
}

function taskReassignAction(task: Task, canReassign: boolean, onReassign: (task: Task) => void): RowAction | null {
  return canReassign && task.status !== "done" ? { label: "Reassign", run: () => onReassign(task) } : null;
}

/** Someone else's task leads with Reassign and keeps its own step in the menu; the coordinator's own leads with its step. */
function arrangeTaskActions(own: RowAction | null, block: RowAction | null, reassign: RowAction | null, team: boolean) {
  const reassignFirst = team && reassign !== null;
  return { primary: reassignFirst ? reassign : own, menu: (reassignFirst ? [own, block] : [block, reassign]).filter(isAction) };
}

/** The task's notes, and why it is blocked and by whom. */
function TaskNotes({ task }: { task: Task }) {
  return (
    <>
      {task.notes ? <p className="mt-1 text-sm text-foreground">{task.notes}</p> : null}
      {task.status === "blocked" ? (
        <p className="mt-1 text-sm text-danger">{task.blockedReason || "Blocked"}<span className="text-xs text-muted-foreground">{task.blockedBy ? ` · ${task.blockedBy}` : ""}{task.blockedAt ? ` · ${formatPortalDateTime(task.blockedAt)}` : ""}</span></p>
      ) : null}
    </>
  );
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
  const done = task.status === "done";
  const { primary, menu } = arrangeTaskActions(
    taskStepAction(task, canUpdate, taskActions),
    taskBlockAction(task, canUpdate, () => setBlocking(true)),
    taskReassignAction(task, canReassign, onReassign),
    team,
  );
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
      <RowTile tone={taskTone(task)} icon={taskIcon(task)} />
      <div className="min-w-0 flex-1 basis-48">
        <p className={cn("text-sm font-semibold", done ? "text-muted-foreground line-through" : "text-foreground")}>{task.title}</p>
        <p className="text-xs text-muted-foreground">{taskMeta(task, team || done)}</p>
        <TaskNotes task={task} />
        {blocking ? <CoordinatorBlockForm task={task} taskActions={taskActions} onClose={() => setBlocking(false)} /> : null}
      </div>
      <WhenLabel when={taskWhen(task, nowMs)} />
      <RowActions title={task.title} primary={primary} filled={filled} busy={taskActions.busy} menu={menu} />
    </li>
  );
}

function issueStatus(issue: Issue): { status: string; detail?: string } {
  if (!isOpenIssue(issue)) return { status: issue.resolvedAt ? `Resolved ${formatPortalTime(issue.resolvedAt, "")}`.trim() : "Resolved" };
  if (!issue.slaDueAt) return { status: "No deadline" };
  if (issue.slaStatus === "overdue") return { status: "Overdue", detail: `was due ${formatPortalDateTime(issue.slaDueAt)}` };
  return { status: `Due ${formatPortalTime(issue.slaDueAt, "")}`.trim(), detail: formatPortalDateTime(issue.slaDueAt) };
}

function issueMeta(issue: Issue): string {
  return [`${capitalize(label(issue.severity))} issue`, issue.affectedArea, issue.ownerName || issue.ownerRole || "Unassigned"].filter(Boolean).join(" · ");
}

type IssueHandling = {
  roleView: PrismCoordinatorRoleView;
  actions: CoordinatorOperatorActionsModel;
};

/** The operator resolves an open issue; another coordinator can take one in their own role (UAT 10.3). */
function issuePrimaryAction(issue: Issue, handling: IssueHandling | undefined, onResolve: () => void): RowAction | null {
  if (!handling || !isOpenIssue(issue)) return null;
  if (handling.roleView.isDesignatedOperator) return { label: "Resolve", run: onResolve };
  return canTakeIssue(issue, handling.roleView) ? { label: "I'm handling this", run: () => void handling.actions.takeIssue(issue.id) } : null;
}

/** Only the operator escalates an open issue to PMCM. */
function issueMenu(issue: Issue, handling: IssueHandling | undefined): RowAction[] {
  if (!handling?.roleView.isDesignatedOperator || !isOpenIssue(issue)) return [];
  return [{ label: "Escalate to PMCM", run: () => void handling.actions.escalateIssue(issue.id, issue.severity, issue.title) }];
}

/** An open issue's description, or how a resolved one was resolved. */
function IssueNote({ issue }: { issue: Issue }) {
  const note = isOpenIssue(issue) ? issue.description : issue.resolution;
  return note ? <p className="mt-1 text-sm text-foreground">{note}</p> : null;
}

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
  const meta = issueMeta(issue);
  const primary = resolving ? null : issuePrimaryAction(issue, handling, () => setResolving(true));
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
      <RowTile tone={tone} icon={tone === "done" ? CircleCheck : Radio} />
      <div className="min-w-0 flex-1 basis-48">
        <p className={cn("text-sm font-semibold", isOpenIssue(issue) ? "text-foreground" : "text-muted-foreground")}>{issue.title}</p>
        <p className="truncate text-xs text-muted-foreground" title={meta}>{meta}</p>
        <IssueNote issue={issue} />
        {resolving && handling ? <ResolveIssueForm issue={issue} actions={handling.actions} onClose={() => setResolving(false)} /> : null}
      </div>
      <span className={cn("mt-2.5 shrink-0 text-xs font-semibold max-sm:hidden", tone === "urgent" ? "text-danger" : "text-muted-foreground")} title={status.detail}>{status.status}</span>
      <RowActions title={issue.title} primary={primary} busy={handling?.actions.busy} menu={issueMenu(issue, handling)} />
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

type Work = ReturnType<typeof coordinatorWork>;
type RenderTask = (task: Task, filled: boolean, team?: boolean) => ReactNode;

/** Who sees what on Team: the operator, the door staff who sign coordinators in, and who logs clearance. */
type TeamAccess = { operator: boolean; doorStaff: boolean; clearance: boolean };

function teamAccess(roleView: PrismCoordinatorRoleView): TeamAccess {
  const operator = Boolean(roleView.isDesignatedOperator);
  // Ingress and egress staff sign coordinators in at the door (UAT 9.7) and log returns and clearance (UAT 10.4).
  return { operator, doorStaff: !operator && Boolean(roleView.canMarkDelegatedAttendance), clearance: canCheckSuppliers(roleView) };
}

function hasTeamTab(work: Work, access: TeamAccess): boolean {
  return access.operator || access.doorStaff || access.clearance || work.team.length > 0 || work.teamIssues.length > 0;
}

function workTabs(work: Work, access: TeamAccess): Array<{ id: Tab; label: string; count: number }> {
  return [
    { id: "mine", label: "Mine", count: work.issues.length + work.mine.length },
    ...(hasTeamTab(work, access) ? [{ id: "team" as const, label: "Team", count: work.team.length + work.teamIssues.length }] : []),
    { id: "done", label: "Done", count: work.doneTasks.length + work.resolvedIssues.length },
  ];
}

function MineTab({ work, handling, row }: { work: Work; handling: IssueHandling; row: RenderTask }) {
  if (!work.issues.length && !work.mine.length) return <Empty>Nothing open for you. Report an issue whenever something goes wrong; PMCM sees it straight away.</Empty>;
  return (
    <>
      {work.issues.length ? <Group id="work-issues" title="Issues" count={work.issues.length}>{work.issues.map((issue) => <IssueRow key={issue.id} issue={issue} handling={handling} />)}</Group> : null}
      {work.mine.length ? <Group id="work-tasks" title="Tasks" count={work.mine.length}>{work.mine.map((task, index) => row(task, index === 0 && task.status !== "blocked"))}</Group> : null}
    </>
  );
}

/** Reassignment requests the operator sent that still wait on PMCM. */
function PendingReassignments({ roleView }: { roleView: PrismCoordinatorRoleView }) {
  const pending = (roleView.taskReassignmentRequests ?? []).filter((request) => request.status === "pending").length;
  if (!pending) return null;
  return <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-5">{pending} reassignment {pending === 1 ? "request waits" : "requests wait"} on PMCM.</p>;
}

function TeamTab({ work, access, handling, row }: { work: Work; access: TeamAccess; handling: IssueHandling; row: RenderTask }) {
  const { roleView, actions } = handling;
  return (
    <>
      {access.operator || access.doorStaff ? <TeamAttendance roleView={roleView} operatorActions={actions} /> : null}
      {work.teamIssues.length ? (
        <Group id="work-team-issues" title="Other issues on the event" count={work.teamIssues.length}>
          {work.teamIssues.map((issue) => <IssueRow key={issue.id} issue={issue} handling={handling} />)}
        </Group>
      ) : null}
      <Group id="work-team" title="Team tasks" count={work.team.length}>
        {work.team.length ? work.team.map((task) => row(task, false, true)) : <li className="px-4 py-4 text-sm text-muted-foreground sm:px-5">No open tasks with the rest of the team.</li>}
      </Group>
      {access.operator ? <PendingReassignments roleView={roleView} /> : null}
      {access.clearance ? <div className="border-t border-border"><CoordinatorClearanceLog roleView={roleView} actions={actions} /></div> : null}
    </>
  );
}

function DoneTab({ work, row }: { work: Work; row: RenderTask }) {
  if (!work.doneTasks.length && !work.resolvedIssues.length) return <p className="px-4 py-5 text-sm text-muted-foreground sm:px-5">Nothing finished yet.</p>;
  return (
    <>
      {work.resolvedIssues.length ? <Group id="done-issues" title="Resolved issues" count={work.resolvedIssues.length}>{work.resolvedIssues.map((issue) => <IssueRow key={issue.id} issue={issue} />)}</Group> : null}
      {work.doneTasks.length ? <Group id="done-tasks" title="Done tasks" count={work.doneTasks.length}>{work.doneTasks.map((task) => row(task, false))}</Group> : null}
    </>
  );
}

function WorkTabList({ tabs, tab, onSelect }: { tabs: ReturnType<typeof workTabs>; tab: Tab; onSelect: (tab: Tab) => void }) {
  return (
    <div role="tablist" aria-label="Tasks and issues" className="inline-flex w-fit gap-1 rounded-lg bg-muted p-1">
      {tabs.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => onSelect(item.id)}
          className={cn("min-h-9 rounded-md px-3 text-sm font-medium", tab === item.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {item.label} <span className="tabular-nums text-muted-foreground">{item.count}</span>
        </button>
      ))}
    </div>
  );
}

function WorkAlerts({ errors }: { errors: Array<string | null | undefined> }) {
  return <>{errors.filter(Boolean).map((error) => <p key={error} role="alert" className={FORM_ALERT}>{error}</p>)}</>;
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
  const access = teamAccess(roleView);
  const work = coordinatorWork(roleView, (task) => isCoordinatorsOwnTask(task, roleView), (issue) => isMyIssue(issue, roleView));
  const handling = { roleView, actions: operatorActions };
  const tabs = workTabs(work, access);
  const row: RenderTask = (task, filled, team = false) => (
    <TaskRow key={task.id} task={task} nowMs={nowMs} filled={filled} canUpdate={canCoordinatorUpdateTask(task, roleView)} canReassign={access.operator} team={team} taskActions={taskActions} onReassign={setReassigning} />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {taskBlockedReason ? <p role="note" className="rounded-lg bg-attention-soft px-3 py-2 text-sm text-attention">{taskBlockedReason}</p> : null}
      <WorkTabList tabs={tabs} tab={tab} onSelect={setTab} />
      <div role="tabpanel" aria-label={tabs.find((item) => item.id === tab)?.label} className="overflow-hidden rounded-2xl border border-border bg-card">
        {tab === "mine" ? <MineTab work={work} handling={handling} row={row} /> : null}
        {tab === "team" ? <TeamTab work={work} access={access} handling={handling} row={row} /> : null}
        {tab === "done" ? <DoneTab work={work} row={row} /> : null}
      </div>
      {tab === "team" && access.operator ? <EventDayCopilotPanel eventId={roleView.event.id} /> : null}
      <WorkAlerts errors={[taskActions.error, reassignment.error, operatorActions.error]} />
      <ReassignTaskDialog task={reassigning} roleView={roleView} reassignment={reassignment} onClose={() => setReassigning(null)} />
    </div>
  );
}
