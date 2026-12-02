import type { PrismCoordinatorRoleView } from "@prism/types";
import { canonicalCoordinatorRole } from "@prism/types";

type Task = PrismCoordinatorRoleView["tasks"][number];
type Issue = PrismCoordinatorRoleView["urgentIssues"][number];

/** How loudly a row asks for the coordinator: red for overdue or critical, amber for open, grey otherwise. */
export type ShiftTone = "urgent" | "attention" | "neutral" | "done";

const CLOSED_TASK = new Set(["done", "cancelled", "closed"]);
const CLOSED_ISSUE = new Set(["resolved", "cancelled", "closed"]);

export function isOpenTask(task: Pick<Task, "status">): boolean {
  return !CLOSED_TASK.has(task.status);
}

export function isOpenIssue(issue: Pick<Issue, "status">): boolean {
  return !CLOSED_ISSUE.has(issue.status);
}

/** When a task is due: its own deadline, else the one its SLA set. */
export function taskDue(task: Pick<Task, "dueAt" | "slaDueAt">): string | null {
  return task.dueAt ?? task.slaDueAt ?? null;
}

function byDue<T>(due: (item: T) => string | null) {
  return (left: T, right: T) => (due(left) ?? "9999").localeCompare(due(right) ?? "9999");
}

export function taskTone(task: Pick<Task, "status" | "slaStatus">): ShiftTone {
  if (task.status === "done") return "done";
  if (task.status === "blocked" || task.slaStatus === "overdue") return "urgent";
  if (task.slaStatus === "due_soon") return "attention";
  return "neutral";
}

export function issueTone(issue: Pick<Issue, "status" | "severity" | "slaStatus">): ShiftTone {
  if (!isOpenIssue(issue)) return "done";
  if (issue.slaStatus === "overdue" || issue.severity === "critical") return "urgent";
  return "attention";
}

const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Open issues, most severe first and then soonest due. */
export function openIssues(issues: Issue[]): Issue[] {
  return issues
    .filter(isOpenIssue)
    .sort((left, right) => (SEVERITY_RANK[left.severity] ?? 4) - (SEVERITY_RANK[right.severity] ?? 4) || byDue<Issue>((issue) => issue.slaDueAt ?? null)(left, right));
}

export type ShiftItem = { kind: "task"; task: Task } | { kind: "issue"; issue: Issue };

type Me = Pick<PrismCoordinatorRoleView, "role" | "isDesignatedOperator"> & { assignment: { coordinatorName: string } };

const sameRole = (left: string, right: string) => (canonicalCoordinatorRole(left) ?? left).trim().toLowerCase() === (canonicalCoordinatorRole(right) ?? right).trim().toLowerCase();
const sameName = (left: string | null | undefined, right: string) => Boolean(left?.trim()) && left!.trim().toLowerCase() === right.trim().toLowerCase();

/**
 * Every coordinator sees all of the event's issues (UAT 10.3), but their own list holds the ones that are theirs: in
 * their role, taken by them, or reported by them. The event day operator handles every issue, so all are theirs.
 */
export function isMyIssue(issue: Pick<Issue, "ownerRole" | "ownerName" | "openedBy">, me: Me): boolean {
  if (me.isDesignatedOperator) return true;
  return (Boolean(issue.ownerRole?.trim()) && sameRole(issue.ownerRole, me.role)) || sameName(issue.ownerName, me.assignment.coordinatorName) || sameName(issue.openedBy, me.assignment.coordinatorName);
}

/** UAT 10.3: an open issue in the coordinator's own role that is not already theirs can be taken. The operator resolves. */
export function canTakeIssue(issue: Pick<Issue, "status" | "ownerRole" | "ownerName">, me: Me): boolean {
  if (me.isDesignatedOperator || !isOpenIssue(issue) || !issue.ownerRole?.trim()) return false;
  return sameRole(issue.ownerRole, me.role) && !sameName(issue.ownerName, me.assignment.coordinatorName);
}

/** What is waiting on the coordinator, for Now: their open issues first, most serious first, then open tasks by deadline. */
export function shiftNextUp(roleView: Pick<PrismCoordinatorRoleView, "tasks" | "urgentIssues"> & Partial<Me>): ShiftItem[] {
  const me = roleView.assignment && roleView.role !== undefined ? (roleView as Me) : null;
  const issues = openIssues(roleView.urgentIssues).filter((issue) => !me || isMyIssue(issue, me)).map((issue): ShiftItem => ({ kind: "issue", issue }));
  const tasks = roleView.tasks.filter(isOpenTask).sort(byDue(taskDue)).map((task): ShiftItem => ({ kind: "task", task }));
  return [...issues, ...tasks];
}

/** Whole minutes a deadline has passed by at `nowMs`, or null when it has not passed or there is none. */
export function minutesLate(due: string | null | undefined, nowMs: number): number | null {
  const at = due ? Date.parse(due) : Number.NaN;
  if (!Number.isFinite(at) || at >= nowMs) return null;
  return Math.floor((nowMs - at) / 60_000);
}

/** "12 min late", "4 h late". */
export function lateLabel(minutes: number): string {
  return minutes < 60 ? `${Math.max(1, minutes)} min late` : `${Math.floor(minutes / 60)} h late`;
}

function dayNumber(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}

/** The lead figure for the event: "Today" on the day, days to go before it, nothing once it is over. */
export function eventCountdown(eventDate: string | undefined, todayKey: string): { value: string; label: string } | undefined {
  if (!eventDate) return undefined;
  const days = dayNumber(eventDate) - dayNumber(todayKey);
  if (!Number.isFinite(days) || days < 0) return undefined;
  if (days === 0) return { value: "Today", label: "Event day" };
  return { value: String(days), label: days === 1 ? "day to go" : "days to go" };
}

/** Where the coordinator is relative to the event: preparing, on the day, or after it. */
export type EventPhase = "before" | "day" | "after";

/**
 * The calendar decides, unless PMCM has already moved the event on: once PMCM starts the event day (ingress often
 * begins the night before) the coordinator is on the day, and once the end is recorded they are after it.
 */
export function eventPhase(eventDate: string | undefined, todayKey: string, live: { status?: string; actualEndedAt?: string | null } = {}): EventPhase {
  if (live.actualEndedAt) return "after";
  if (live.status === "event_day") return "day";
  if (!eventDate) return "before";
  const days = dayNumber(eventDate) - dayNumber(todayKey);
  if (days > 0) return "before";
  return days === 0 ? "day" : "after";
}

type Schedule = NonNullable<PrismCoordinatorRoleView["schedule"]>;
type Segment = Schedule["days"][number]["segments"][number];
type Timer = PrismCoordinatorRoleView["timer"];

/**
 * What is on now and what comes next, from the published run sheet. The live timer names the running segment; without
 * one, the first segment still marked active counts as on now, and the next is the first one still planned after it.
 */
export function runSheetNowAndNext(schedule: Schedule | undefined, timer: Timer): { now?: Segment; next?: Segment; upcoming: Segment[]; secondsRemaining?: number; progress?: number } {
  if (!schedule?.authored) return { upcoming: [] };
  const segments = schedule.days.flatMap((day) => day.segments).sort((left, right) => left.plannedStartAt.localeCompare(right.plannedStartAt) || left.sequence - right.sequence);
  const now = segments.find((segment) => segment.id === timer?.segmentId) ?? segments.find((segment) => segment.status === "active");
  const after = now ? segments.slice(segments.indexOf(now) + 1) : segments;
  const upcoming = after.filter((segment) => segment.status === "planned");
  return { now, next: upcoming[0], upcoming, secondsRemaining: timer?.secondsRemaining, progress: segmentProgress(timer) };
}

/** How far through the running segment the timer is, from 0 to 1; undefined without a running timer. */
function segmentProgress(timer: Timer): number | undefined {
  const elapsed = timer?.secondsElapsed;
  const remaining = timer?.secondsRemaining;
  if (elapsed === undefined || remaining === undefined || elapsed + remaining <= 0) return undefined;
  return Math.min(1, Math.max(0, elapsed / (elapsed + remaining)));
}

/** Countdown text for the live panel: "8:42", or "1:05:00" past an hour. */
export function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** The kinds of problem a coordinator reports on site. The kind leads the issue's title, so PMCM sees it in every list. */
export const QUICK_ISSUE_TYPES = ["Supplier", "Guest", "Equipment", "Venue or safety", "Other"] as const;
export type QuickIssueType = (typeof QUICK_ISSUE_TYPES)[number];

/** "Supplier: Caterer is 30 minutes late", or "Supplier issue · Kitchen" when nothing was typed. */
export function quickIssueTitle(type: QuickIssueType, note: string, area: string): string {
  const firstLine = note.trim().split("\n")[0]?.trim() ?? "";
  if (firstLine) return `${type}: ${firstLine}`.slice(0, 120);
  return area.trim() ? `${type} issue · ${area.trim()}` : `${type} issue`;
}

/** Places to pick from when reporting: the run sheet's locations, then areas used in earlier reports, then the venue. */
export function issueAreaOptions(roleView: Pick<PrismCoordinatorRoleView, "schedule" | "urgentIssues">, venue: string | undefined, limit = 6): string[] {
  const fromSchedule = (roleView.schedule?.days ?? []).flatMap((day) => day.segments.map((segment) => segment.location));
  const fromIssues = roleView.urgentIssues.map((issue) => issue.affectedArea);
  const seen = new Set<string>();
  const options: string[] = [];
  for (const area of [...fromSchedule, ...fromIssues, venue ?? ""]) {
    const name = area?.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    options.push(name);
  }
  return options.slice(0, limit);
}

/** Ready-made reasons for blocking a task, so the most common ones take one tap. */
export const TASK_BLOCK_REASONS = ["Waiting on supplier", "Waiting on venue", "Need PMCM"] as const;

/** How Now shows attendance: nothing, the one-tap arrival, the recorded mark as a line, or all three choices. */
export type QuickAttendanceMode = "hidden" | "one-tap" | "recorded" | "choices";

export function quickAttendanceMode(form: { hasAssignment: boolean; windowOpen: boolean; canMark: boolean; replaced: boolean; status: string; pendingChoice: string | null }, recorded: boolean, expanded: boolean): QuickAttendanceMode {
  if (!form.hasAssignment || (!form.windowOpen && !recorded)) return "hidden";
  if (expanded || form.pendingChoice) return "choices";
  if (recorded) return "recorded";
  return form.windowOpen && form.canMark && !form.replaced ? "one-tap" : "choices";
}

const TASK_RANK: Record<string, number> = { blocked: 0, in_progress: 1 };

export type CoordinatorWork = {
  /** The coordinator's own open issues. */
  issues: Issue[];
  /** The rest of the event's open issues, which every coordinator can see. */
  teamIssues: Issue[];
  /** The coordinator's own open tasks: blocked first, then in progress, then by deadline. */
  mine: Task[];
  /** Open tasks other people own, in the same order. */
  team: Task[];
  doneTasks: Task[];
  resolvedIssues: Issue[];
};

/** Tasks & issues, split the way the page shows them. Cancelled and closed tasks are left out. */
export function coordinatorWork(roleView: Pick<PrismCoordinatorRoleView, "tasks" | "urgentIssues">, isOwn: (task: Task) => boolean, isOwnIssue: (issue: Issue) => boolean = () => true): CoordinatorWork {
  const live = roleView.tasks.filter((task) => task.status !== "cancelled" && task.status !== "closed");
  const open = live.filter(isOpenTask).sort((left, right) => (TASK_RANK[left.status] ?? 2) - (TASK_RANK[right.status] ?? 2) || byDue(taskDue)(left, right));
  return {
    issues: openIssues(roleView.urgentIssues).filter(isOwnIssue),
    teamIssues: openIssues(roleView.urgentIssues).filter((issue) => !isOwnIssue(issue)),
    mine: open.filter(isOwn),
    team: open.filter((task) => !isOwn(task)),
    doneTasks: live.filter((task) => task.status === "done"),
    resolvedIssues: roleView.urgentIssues.filter((issue) => !isOpenIssue(issue)),
  };
}

/** The Tasks & issues status: "1 open issue · 3 open tasks · 1 blocked", or that nothing is waiting. */
export function workSummary(roleView: Pick<PrismCoordinatorRoleView, "tasks" | "urgentIssues">): string {
  const issues = openIssues(roleView.urgentIssues).length;
  const tasks = roleView.tasks.filter(isOpenTask);
  const blocked = tasks.filter((task) => task.status === "blocked").length;
  if (!issues && !tasks.length) return "Nothing open right now";
  return [
    issues ? `${issues} open ${issues === 1 ? "issue" : "issues"}` : null,
    tasks.length ? `${tasks.length} open ${tasks.length === 1 ? "task" : "tasks"}` : null,
    blocked ? `${blocked} blocked` : null,
  ].filter(Boolean).join(" · ");
}
