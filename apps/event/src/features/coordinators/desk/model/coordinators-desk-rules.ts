import { isActiveCoordinatorAssignmentStatus, isWithinCoordinatorAttendanceWindow } from "@prism/types";
import type {
  CoordinatorRole,
  CreateEventDayTaskInput,
  CreateUrgentIssueInput,
  PrismAcknowledgementReminderResult,
  PrismCoordinator,
  PrismCoordinatorRoleView,
  UpdateCoordinatorAttendanceInput,
} from "@prism/types";
import { COORDINATOR_ROLES, canonicalCoordinatorRole } from "@prism/types";
import { asIsoDateTime } from "@/features/live-ops/workspace/model/live-ops-workspace-rules";

export function sameCoordinatorName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function isCoordinatorAssignmentActive(assignment: { status?: string }): boolean {
  return isActiveCoordinatorAssignmentStatus(assignment.status);
}

export type CoordinatorRoleViewSource =
  | { kind: "event" }
  | { kind: "wait" }
  | { kind: "focus"; view: PrismCoordinatorRoleView }
  | { kind: "error"; message: string };

/**
 * Where the open event's role view comes from. On the home's default event, the focus read the shell started with the
 * workspace covers it; an event the coordinator picked, or a focus that names another event, gets its own read.
 */
export function coordinatorRoleViewSource(
  focus: { status: "pending" | "ready" | "error"; data: PrismCoordinatorRoleView | null | undefined; error: Error | null } | null,
  eventId: string | undefined,
): CoordinatorRoleViewSource {
  if (!focus) return { kind: "event" };
  if (focus.data && focus.data.event.id === eventId) return { kind: "focus", view: focus.data };
  if (focus.status === "pending") return { kind: "wait" };
  if (focus.error) return { kind: "error", message: focus.error.message };
  return { kind: "event" };
}

function skillKey(skill: string) {
  return skill.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** A coordinator matches the desk's skill filter only when tagged with every selected skill. */
export function coordinatorHasAllSkills(coordinator: Pick<PrismCoordinator, "skillsTags">, skills: string[]): boolean {
  const tags = new Set(coordinator.skillsTags.map(skillKey));
  return skills.every((skill) => tags.has(skillKey(skill)));
}

export function coordinatorSkillFilterOptions(
  coordinators: Pick<PrismCoordinator, "active" | "roleTags" | "skillsTags">[],
  role: CoordinatorRole | "all",
): string[] {
  if (role === "all") return [];

  const options = new Map<string, string>();
  for (const coordinator of coordinators) {
    if (!coordinator.active || !coordinator.roleTags.some((tag) => canonicalCoordinatorRole(tag) === role)) continue;
    for (const skill of coordinator.skillsTags) {
      const label = skill.normalize("NFC").trim().replace(/\s+/g, " ");
      const key = label.toLowerCase();
      if (key && !options.has(key)) options.set(key, label);
    }
  }

  return [...options.entries()]
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([, label]) => label);
}

/** Ack refresh failures must not wipe the role-safe desk (PA-294). */
export function shouldPreserveRoleViewOnAcknowledgeFailure() {
  return true;
}

export function isRegistrationCoordinatorRole(role?: string | null): boolean {
  if (!role) return false;
  return /\bregistration\b/i.test(role);
}

export function pickActiveAssignment<T extends { attendanceStatus?: string; status?: string }>(
  assignments: T[],
): T | undefined {
  return assignments.find(isCoordinatorAssignmentActive) ?? assignments[0];
}

/* ── EP-11-S02: coordinator task and issue logging ──────────────── */

/** The literal the backend special-cases at live-ops-read-models.service.ts:72. */
const GENERAL_COORDINATOR = "General Coordinator";

type CoordinatorRoleViewLike = {
  role: string;
  assignment: { coordinatorName: string };
};

function trimmed(value?: string): string {
  return value?.trim() ?? "";
}

/**
 * The roles a coordinator may give a new task, matching the API's task scope check: the designated Event Day System
 * Operator (and PMCM) may use any catalog role; every other coordinator only their own. A coordinator whose role is
 * outside the catalog (text saved before the catalog was enforced) gets none: the API refuses their new tasks
 * outright, so there is no role the desk could offer. Their existing tasks stay readable and updatable.
 */
export function taskAssignedRoleOptions(roleView: CoordinatorRoleViewLike, { canAssignAnyRole }: { canAssignAnyRole: boolean }): CoordinatorRole[] {
  if (canAssignAnyRole) return [...COORDINATOR_ROLES];
  const ownRole = canonicalCoordinatorRole(roleView.role);
  return ownRole ? [ownRole] : [];
}

/**
 * True when the task will not come back in this coordinator's own role view.
 * Mirrors the backend filter at live-ops-read-models.service.ts:67-74, which
 * admits a task only if assignedRole matches the coordinator's role, ownerName
 * matches their name, or assignedRole is literally "General Coordinator".
 */
export function isTaskOutsideOwnQueue({
  assignedRole,
  ownRole,
  assignToMe,
}: {
  assignedRole: string;
  ownRole: string;
  assignToMe: boolean;
}): boolean {
  if (assignToMe) return false;
  const role = trimmed(assignedRole);
  if (sameCoordinatorName(role, GENERAL_COORDINATOR)) return false;
  const assignedCanonicalRole = canonicalCoordinatorRole(role);
  const ownCanonicalRole = canonicalCoordinatorRole(ownRole);
  if (assignedCanonicalRole && ownCanonicalRole) return assignedCanonicalRole !== ownCanonicalRole;
  return !sameCoordinatorName(role, trimmed(ownRole));
}

export function buildCoordinatorTaskInput({
  title,
  assignedRole,
  priority,
  notes,
  dueAt,
  assignToMe,
  roleView,
}: {
  title: string;
  assignedRole: CoordinatorRole;
  priority?: string;
  notes?: string;
  dueAt?: string;
  assignToMe: boolean;
  roleView: CoordinatorRoleViewLike;
}): CreateEventDayTaskInput {
  const isoDueAt = asIsoDateTime(trimmed(dueAt));
  return {
    title: trimmed(title),
    assignedRole,
    ...(trimmed(priority) ? { priority: trimmed(priority) } : {}),
    ...(trimmed(notes) ? { notes: trimmed(notes) } : {}),
    ...(isoDueAt ? { dueAt: isoDueAt } : {}),
    // Finding 8: the backend compares ownerName against the assignment name,
    // so this must be assignment.coordinatorName and never session.name.
    ...(assignToMe ? { ownerName: roleView.assignment.coordinatorName } : {}),
  };
}

export function buildCoordinatorIssueInput({
  title,
  severity,
  affectedArea,
  description,
  slaDueAt,
  assignToMe,
  roleView,
}: {
  title: string;
  severity?: string;
  affectedArea?: string;
  description?: string;
  slaDueAt?: string;
  assignToMe: boolean;
  roleView: CoordinatorRoleViewLike;
}): CreateUrgentIssueInput {
  const isoSlaDueAt = asIsoDateTime(trimmed(slaDueAt));
  const ownerRole = assignToMe ? canonicalCoordinatorRole(roleView.role) : undefined;
  return {
    title: trimmed(title),
    ...(trimmed(severity) ? { severity: trimmed(severity) } : {}),
    ...(trimmed(affectedArea) ? { affectedArea: trimmed(affectedArea) } : {}),
    ...(trimmed(description) ? { description: trimmed(description) } : {}),
    ...(isoSlaDueAt ? { slaDueAt: isoSlaDueAt } : {}),
    // Leaving ownerRole unset keeps the issue in Open triage: the server infers
    // Assigned from ownerRole or ownerName at live-operations.service.ts:195.
    ...(assignToMe
      ? {
          ...(ownerRole ? { ownerRole } : {}),
          ownerName: roleView.assignment.coordinatorName,
        }
      : {}),
  };
}

/* ── EP-11-S03: coordinator self-attendance marking ──────────────── */

/**
 * The three statuses a coordinator may set for themselves, and the ONLY
 * constraint on the wire value: updateCoordinatorAttendanceSchema types `status`
 * as nonEmptyStringSchema, not an enum, so parseContract will NOT reject an
 * invalid status. CoordinatorAttendanceStatus also defines `pending`, a schema
 * default nobody chooses, and `replaced`, written by the PMCM replacement flow
 * (live-operations.service.ts:505-517). Neither is offered here.
 */
export const COORDINATOR_ATTENDANCE_CHOICES = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late arrival" },
  { value: "absent", label: "Absent" },
] as const;

export type CoordinatorAttendanceChoice = (typeof COORDINATOR_ATTENDANCE_CHOICES)[number]["value"];

type AssignmentLifecycle = { attendanceStatus?: string; status?: string };

/**
 * PA-299: the coordinator's own attendance comes from the attendance vocabulary
 * or the "pending" default, and never from assignment.status, which is the
 * acknowledgment vocabulary (pending_acknowledgement / acknowledged). Mixing the
 * two put an ack value in front of a control comparing against present / late /
 * absent.
 */
export function resolveOwnAttendanceStatus(
  assignment?: { attendanceStatus?: string } | null,
): string {
  return assignment?.attendanceStatus ?? "pending";
}

/** Display label for a pending confirm, or null when nothing is pending. */
export function attendanceChoiceLabel(choice: CoordinatorAttendanceChoice | null): string | null {
  return COORDINATOR_ATTENDANCE_CHOICES.find((item) => item.value === choice)?.label ?? null;
}

/**
 * pickActiveAssignment falls back to assignments[0], so a replaced assignment
 * can still reach the view and must not be offered attendance buttons. Both
 * fields are checked because replaceCoordinatorAssignment writes both in one
 * transaction. This is a lifecycle question, not an attendance one — `replaced`
 * is a legitimate member of the assignment-status vocabulary — so it is not the
 * PA-299 mistake of reading an attendance value out of the ack vocabulary.
 */
export function isReplacedAssignment(assignment?: AssignmentLifecycle | null): boolean {
  if (!assignment) return false;
  return assignment.attendanceStatus === "replaced" || assignment.status === "replaced";
}

/**
 * Deliberately has NO `attendanceStatus === "absent"` condition. The reliability
 * note Absent writes is irreversible, but attendanceStatus is not: the update
 * overwrites it, so a coordinator who marked Absent can still correct
 * themselves. A permanent lockout is not in AC1 and would be a defect.
 */
export function canMarkOwnAttendance({
  assignment,
  busy,
  attendanceBusy = false,
  windowOpen,
}: {
  assignment?: AssignmentLifecycle | null;
  busy: boolean;
  attendanceBusy?: boolean;
  /** From isWithinCoordinatorAttendanceWindow. Outside the window the API rejects coordinator marks. */
  windowOpen: boolean;
}): boolean {
  if (!assignment || busy || attendanceBusy || !windowOpen) return false;
  return !isReplacedAssignment(assignment);
}

/** Recorded attendance, shown as text once the window has closed. Null when PMCM has no record to show. */
export function recordedAttendanceLabel(attendanceStatus: string): string | null {
  return COORDINATOR_ATTENDANCE_CHOICES.find((item) => item.value === attendanceStatus)?.label ?? null;
}

/** Disables the status already set (a no-op), and everything when marking is off. */
export function isAttendanceChoiceDisabled({
  choice,
  attendanceStatus,
  canMark,
}: {
  choice: CoordinatorAttendanceChoice;
  attendanceStatus: string;
  canMark: boolean;
}): boolean {
  if (!canMark) return true;
  return choice === attendanceStatus;
}

/**
 * REJECT half of the pending-confirm guard. A confirm prompt can outlive the
 * state it was opened against: a PMCM replacement or a role-view refresh can
 * retire the assignment while the prompt is still on screen. Hiding the prompt
 * is a render concern and can lose that race, so the confirm handler re-checks
 * here at submit time — that is the actual guarantee no request leaves.
 *
 * Delegates to canMarkOwnAttendance, which is where isReplacedAssignment and
 * the missing-assignment check already live, so the two paths cannot drift.
 */
export function canConfirmPendingAttendance({
  assignment,
  pendingChoice,
  busy,
  windowOpen,
}: {
  assignment?: AssignmentLifecycle | null;
  pendingChoice: CoordinatorAttendanceChoice | null;
  busy: boolean;
  windowOpen: boolean;
}): boolean {
  if (!pendingChoice) return false;
  return canMarkOwnAttendance({ assignment, busy, windowOpen });
}

/**
 * Absent writes a severity 'critical' reliability note against a permanent
 * profile with no retraction path (live-operations.service.ts:627). Late writes
 * one at 'warning' and is deliberately NOT gated: it is the status a coordinator
 * taps while already behind schedule, where the friction costs more than a
 * warning-level note protects.
 */
export function requiresAttendanceConfirmation(choice: CoordinatorAttendanceChoice): boolean {
  return choice === "absent";
}

/**
 * notes is sent empty on purpose. It flows verbatim into the permanent
 * reliability-note text (live-operations.service.ts:626) and is irreversible;
 * whether a coordinator may write their own reason is a product decision pending
 * with Ms. Mys. Deliberate deferral, not an oversight.
 */
export function buildCoordinatorAttendanceInput(
  choice: CoordinatorAttendanceChoice,
): UpdateCoordinatorAttendanceInput {
  return { status: choice, notes: "" };
}

/* ── Operator designation, task progress, supplier checks, availability ── */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The API treats ingress and egress alike (event-live-ops-command.service.ts isIngressRole). */
export function isIngressOrEgressRole(role?: string | null): boolean {
  return /ingress|egress/i.test(role ?? "");
}

/** Mirrors the API's operator designation check: working the event and not declined. */
export function isOperatorEligibleAssignment(assignment: { status?: string; coordinatorId?: string | null }): boolean {
  return Boolean(assignment.coordinatorId) && isCoordinatorAssignmentActive(assignment) && assignment.status !== "declined";
}

/**
 * The active assignment for one person in one role. Acknowledgement belongs to this pair: a status on the
 * same person's assignment for another role must never be shown on this role's card.
 */
export function activeAssignmentForRole<T extends { coordinatorId?: string | null; role: string; status?: string }>(
  assignments: T[],
  coordinatorId: string,
  role: string,
): T | undefined {
  return assignments.find((a) => a.coordinatorId === coordinatorId && canonicalCoordinatorRole(a.role) === role && isCoordinatorAssignmentActive(a));
}

/** Another role this person already holds in the same event, if any. */
export function otherActiveRoleAssignment<T extends { coordinatorId?: string | null; role: string; status?: string }>(
  assignments: T[],
  coordinatorId: string,
  role: string,
): T | undefined {
  return assignments.find((a) => a.coordinatorId === coordinatorId && canonicalCoordinatorRole(a.role) !== role && isCoordinatorAssignmentActive(a));
}

/**
 * Mirrors the API's task update scope (requireTaskScope). The operator may update any task; other
 * coordinators only tasks for their own role that are unowned or owned by them. The role view also
 * lists General Coordinator tasks, which the API refuses to let a regular coordinator change.
 */
export function canCoordinatorUpdateTask(
  task: { assignedRole: string; ownerName?: string | null },
  view: { role: string; isDesignatedOperator?: boolean; assignment: { coordinatorName: string } },
): boolean {
  return Boolean(view.isDesignatedOperator) || isCoordinatorsOwnTask(task, view);
}

/** The coordinator's own work: a task for their role that nobody else has taken. */
export function isCoordinatorsOwnTask(
  task: { assignedRole: string; ownerName?: string | null },
  view: { role: string; assignment: { coordinatorName: string } },
): boolean {
  const owner = trimmed(task.ownerName ?? undefined);
  const ownedByAnother = owner !== "" && !sameCoordinatorName(owner, view.assignment.coordinatorName);
  return sameCoordinatorName(task.assignedRole, view.role) && !ownedByAnother;
}

/** Coordinators the operator can mark: everyone still working the event except the operator. */
export function delegatedAttendanceTargets<T extends { id: string; status?: string }>(assignments: T[], ownAssignmentId: string): T[] {
  return assignments.filter((item) => item.id !== ownAssignmentId && isCoordinatorAssignmentActive(item));
}

const SUPPLIER_SITE_STEPS = [
  { status: "arrived", label: "Arrived" },
  { status: "set_up_ready", label: "Set up and ready" },
  { status: "done_leaving", label: "Done and leaving" },
] as const;

export type SupplierSiteStep = (typeof SUPPLIER_SITE_STEPS)[number];

/**
 * The single forward step the API accepts next for a supplier (arrived, then set up and ready, then done and
 * leaving). Any unreported state counts as before arrival. Null once complete or while readiness is unconfirmed.
 */
export function nextSupplierSiteStep(supplier: { readinessStatus?: string; eventDayStatus?: string }): SupplierSiteStep | null {
  if (supplier.readinessStatus !== "confirmed") return null;
  const index = SUPPLIER_SITE_STEPS.findIndex((step) => step.status === supplier.eventDayStatus);
  return SUPPLIER_SITE_STEPS[index + 1] ?? null;
}

type SupplierSiteFacts = { readinessStatus?: string; eventDayStatus?: string; verificationStatus?: string };

/** What a coordinator can do to a supplier on site: report its next step, verify its setup, or dispute it. */
export type SupplierSiteAction = { kind: "step"; step: SupplierSiteStep } | { kind: "verify" } | { kind: "dispute" };

export type SupplierSiteState = {
  label: string;
  tone: "success" | "attention" | "danger" | "muted";
  /** The one action shown as a button; the rest sit in the row's menu. */
  primary: SupplierSiteAction | null;
  more: SupplierSiteAction[];
  /** Still waiting on the coordinator: not here, setting up, a setup to verify, or a dispute. */
  needsYou: boolean;
};

/** Once a supplier is on site its setup can be verified (until it is) and disputed (until it is). */
function siteChecks(supplier: SupplierSiteFacts, onSite: boolean): SupplierSiteAction[] {
  if (!onSite) return [];
  const checks: SupplierSiteAction[] = [];
  if (supplier.verificationStatus !== "verified") checks.push({ kind: "verify" });
  if (supplier.verificationStatus !== "disputed") checks.push({ kind: "dispute" });
  return checks;
}

/**
 * Where a supplier stands on site and what the coordinator does next. A setup that is ready but unchecked leads with
 * Verify; before that the next step is reporting arrival or setup; a verified or departed supplier needs nothing.
 */
export function supplierSiteState(supplier: SupplierSiteFacts): SupplierSiteState {
  const step = nextSupplierSiteStep(supplier);
  const stepAction: SupplierSiteAction | null = step ? { kind: "step", step } : null;
  const onSite = Boolean(supplier.eventDayStatus) && supplier.eventDayStatus !== "not_started";
  const checks = siteChecks(supplier, onSite);
  const state = (label: string, tone: SupplierSiteState["tone"], primary: SupplierSiteAction | null, needsYou: boolean): SupplierSiteState => ({
    label, tone, primary, needsYou,
    more: [stepAction, ...checks].filter((action): action is SupplierSiteAction => action !== null && action !== primary && !(primary?.kind === action.kind)),
  });
  if (supplier.eventDayStatus === "done_leaving") return state("Left", "muted", null, false);
  if (supplier.verificationStatus === "disputed") return state("Setup disputed", "danger", null, true);
  if (supplier.verificationStatus === "verified") return state("Verified", "success", null, false);
  if (supplier.eventDayStatus === "set_up_ready") return state("Set up, not verified", "attention", { kind: "verify" }, true);
  if (supplier.readinessStatus !== "confirmed") return state("Not confirmed ready", "muted", null, false);
  return state(onSite ? "Arrived, setting up" : "Not here yet", "muted", stepAction, true);
}

/** Only suppliers with a confirmed assignment are on site, so only those have a setup to check. */
export function confirmedSupplierChecks<T extends { assignmentStatus?: string }>(suppliers: T[]): T[] {
  return suppliers.filter((supplier) => supplier.assignmentStatus === "confirmed");
}

/**
 * Event dates and the API's availability overlap check work in whole UTC days, so unavailable dates
 * are entered as first and last day and stored as [00:00 of the first day, 00:00 after the last day).
 * Entering local date-times instead would leak part of a neighbouring day into the block.
 */
export function availabilityRangeFromDates(firstDay: string, lastDay: string): { startsAt: string; endsAt: string } {
  const start = Date.parse(`${firstDay}T00:00:00.000Z`);
  const last = Date.parse(`${lastDay}T00:00:00.000Z`);
  if (Number.isNaN(start) || Number.isNaN(last)) throw new Error("Choose the first and last unavailable day.");
  if (last < start) throw new Error("The last unavailable day cannot be before the first.");
  return { startsAt: new Date(start).toISOString(), endsAt: new Date(last + DAY_MS).toISOString() };
}

export function formatAvailabilityRange(entry: { startsAt: string; endsAt: string }): string {
  const first = new Date(entry.startsAt).toISOString().slice(0, 10);
  const last = new Date(Date.parse(entry.endsAt) - 1).toISOString().slice(0, 10);
  return first === last ? first : `${first} to ${last}`;
}

export function describeReminderResult(result: PrismAcknowledgementReminderResult | null): string {
  if (!result) return "Reminders were not sent. Check the PMCM status message.";
  if (result.reminders.length === 0) {
    return `No pending acknowledgments are within ${result.leadTimeDays} days of their event, so no reminders were sent.`;
  }
  const failed = result.reminders.filter((item) => item.status === "failed").length;
  const reminded = result.reminders.length - failed;
  const summary = `${reminded} pending coordinator${reminded === 1 ? "" : "s"} reminded.`;
  return failed ? `${summary} ${failed} could not be sent; check the PMCM status message.` : summary;
}

/**
 * Resolve the role used by both task preview and submission: the chosen role, else the coordinator's own, else
 * General Coordinator. When `allowed` is given, a role outside it (say, one picked before an operator designation was
 * revoked) gives way to the first allowed role, so the form never sends a role the API refuses.
 */
export function resolveCoordinatorTaskRole(selected: string, ownRole?: string, allowed?: readonly CoordinatorRole[]): CoordinatorRole {
  const role = canonicalCoordinatorRole(selected) || canonicalCoordinatorRole(ownRole) || GENERAL_COORDINATOR;
  return !allowed?.length || allowed.includes(role) ? role : allowed[0];
}

export function coordinatorRoleDataStatus(status: string, hasRoleView: boolean) {
  if (status === "loading") return "loading";
  if (status === "error") return "unavailable";
  return hasRoleView ? "ready" : "pending";
}

/** Same rule the API enforces on coordinator marks: the day before through the day after the event, Manila time. */
export function isCoordinatorAttendanceOpen(eventDate: string | undefined, todayKey: string): boolean {
  return Boolean(eventDate) && isWithinCoordinatorAttendanceWindow(eventDate ?? "", todayKey);
}
