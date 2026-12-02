import type { PrismCoordinatorRoleView } from "@prism/types";
import { canonicalCoordinatorRole } from "@prism/types";

type Task = PrismCoordinatorRoleView["tasks"][number];
type Issue = PrismCoordinatorRoleView["urgentIssues"][number];

export type ShiftTone = "urgent" | "attention" | "neutral" | "done";

const CLOSED_TASK = new Set(["done", "cancelled", "closed"]);
const CLOSED_ISSUE = new Set(["resolved", "cancelled", "closed"]);

export function isOpenTask(task: Pick<Task, "status">): boolean {
  return !CLOSED_TASK.has(task.status);
}

export function isOpenIssue(issue: Pick<Issue, "status">): boolean {
  return !CLOSED_ISSUE.has(issue.status);
}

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

export function openIssues(issues: Issue[]): Issue[] {
  return issues
    .filter(isOpenIssue)
    .sort((left, right) => (SEVERITY_RANK[left.severity] ?? 4) - (SEVERITY_RANK[right.severity] ?? 4) || byDue<Issue>((issue) => issue.slaDueAt ?? null)(left, right));
}

export type ShiftItem = { kind: "task"; task: Task } | { kind: "issue"; issue: Issue };

type Me = Pick<PrismCoordinatorRoleView, "role" | "isDesignatedOperator"> & { assignment: { coordinatorName: string } };

const sameRole = (left: string, right: string) => (canonicalCoordinatorRole(left) ?? left).trim().toLowerCase() === (canonicalCoordinatorRole(right) ?? right).trim().toLowerCase();
const sameName = (left: string | null | undefined, right: string) => Boolean(left?.trim()) && left!.trim().toLowerCase() === right.trim().toLowerCase();

export function isMyIssue(issue: Pick<Issue, "ownerRole" | "ownerName" | "openedBy">, me: Me): boolean {
  if (me.isDesignatedOperator) return true;
  return (Boolean(issue.ownerRole?.trim()) && sameRole(issue.ownerRole, me.role)) || sameName(issue.ownerName, me.assignment.coordinatorName) || sameName(issue.openedBy, me.assignment.coordinatorName);
}

export function canTakeIssue(issue: Pick<Issue, "status" | "ownerRole" | "ownerName">, me: Me): boolean {
  if (me.isDesignatedOperator || !isOpenIssue(issue) || !issue.ownerRole?.trim()) return false;
  return sameRole(issue.ownerRole, me.role) && !sameName(issue.ownerName, me.assignment.coordinatorName);
}

export function shiftNextUp(roleView: Pick<PrismCoordinatorRoleView, "tasks" | "urgentIssues"> & Partial<Me>): ShiftItem[] {
  const me = roleView.assignment && roleView.role !== undefined ? (roleView as Me) : null;
  const issues = openIssues(roleView.urgentIssues).filter((issue) => !me || isMyIssue(issue, me)).map((issue): ShiftItem => ({ kind: "issue", issue }));
  const tasks = roleView.tasks.filter(isOpenTask).sort(byDue(taskDue)).map((task): ShiftItem => ({ kind: "task", task }));
  return [...issues, ...tasks];
}

export function minutesLate(due: string | null | undefined, nowMs: number): number | null {
  const at = due ? Date.parse(due) : Number.NaN;
  if (!Number.isFinite(at) || at >= nowMs) return null;
  return Math.floor((nowMs - at) / 60_000);
}

export function lateLabel(minutes: number): string {
  return minutes < 60 ? `${Math.max(1, minutes)} min late` : `${Math.floor(minutes / 60)} h late`;
}

function dayNumber(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}

export function eventCountdown(eventDate: string | undefined, todayKey: string): { value: string; label: string } | undefined {
  if (!eventDate) return undefined;
  const days = dayNumber(eventDate) - dayNumber(todayKey);
  if (!Number.isFinite(days) || days < 0) return undefined;
  if (days === 0) return { value: "Today", label: "Event day" };
  return { value: String(days), label: days === 1 ? "day to go" : "days to go" };
}

export type EventPhase = "before" | "day" | "after";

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

export function runSheetNowAndNext(schedule: Schedule | undefined, timer: Timer): { now?: Segment; next?: Segment; upcoming: Segment[]; secondsRemaining?: number; progress?: number } {
  if (!schedule?.authored) return { upcoming: [] };
  const segments = schedule.days.flatMap((day) => day.segments).sort((left, right) => left.plannedStartAt.localeCompare(right.plannedStartAt) || left.sequence - right.sequence);
  const now = segments.find((segment) => segment.id === timer?.segmentId) ?? segments.find((segment) => segment.status === "active");
  const after = now ? segments.slice(segments.indexOf(now) + 1) : segments;
  const upcoming = after.filter((segment) => segment.status === "planned");
  return { now, next: upcoming[0], upcoming, secondsRemaining: timer?.secondsRemaining, progress: segmentProgress(timer) };
}

function segmentProgress(timer: Timer): number | undefined {
  const elapsed = timer?.secondsElapsed;
  const remaining = timer?.secondsRemaining;
  if (elapsed === undefined || remaining === undefined || elapsed + remaining <= 0) return undefined;
  return Math.min(1, Math.max(0, elapsed / (elapsed + remaining)));
}

export function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

export const QUICK_ISSUE_TYPES = ["Supplier", "Guest", "Equipment", "Venue or safety", "Other"] as const;
export type QuickIssueType = (typeof QUICK_ISSUE_TYPES)[number];

export function quickIssueTitle(type: QuickIssueType, note: string, area: string): string {
  const firstLine = note.trim().split("\n")[0]?.trim() ?? "";
  if (firstLine) return `${type}: ${firstLine}`.slice(0, 120);
  return area.trim() ? `${type} issue · ${area.trim()}` : `${type} issue`;
}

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

export const TASK_BLOCK_REASONS = ["Waiting on supplier", "Waiting on venue", "Need PMCM"] as const;

export type QuickAttendanceMode = "hidden" | "one-tap" | "recorded" | "choices";

export function quickAttendanceMode(form: { hasAssignment: boolean; windowOpen: boolean; canMark: boolean; replaced: boolean; status: string; pendingChoice: string | null }, recorded: boolean, expanded: boolean): QuickAttendanceMode {
  if (!form.hasAssignment || (!form.windowOpen && !recorded)) return "hidden";
  if (expanded || form.pendingChoice) return "choices";
  if (recorded) return "recorded";
  return form.windowOpen && form.canMark && !form.replaced ? "one-tap" : "choices";
}

const TASK_RANK: Record<string, number> = { blocked: 0, in_progress: 1 };

export type CoordinatorWork = {
  issues: Issue[];
  teamIssues: Issue[];
  mine: Task[];
  team: Task[];
  doneTasks: Task[];
  resolvedIssues: Issue[];
};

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
