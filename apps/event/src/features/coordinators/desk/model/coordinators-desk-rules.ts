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
import { errorText } from "@prism/ui/error-text";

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

export function coordinatorRoleViewSource(
  focus: { status: "pending" | "ready" | "error"; data: PrismCoordinatorRoleView | null | undefined; error: Error | null } | null,
  eventId: string | undefined,
): CoordinatorRoleViewSource {
  if (!focus) return { kind: "event" };
  if (focus.data && focus.data.event.id === eventId) return { kind: "focus", view: focus.data };
  if (focus.status === "pending") return { kind: "wait" };
  if (focus.error) return { kind: "error", message: errorText(focus.error, "Couldn't load this coordinator. Try again.") };
  return { kind: "event" };
}

function skillKey(skill: string) {
  return skill.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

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
  return assignments.find(isCoordinatorAssignmentActive);
}


const GENERAL_COORDINATOR = "General Coordinator";

type CoordinatorRoleViewLike = {
  role: string;
  assignment: { coordinatorName: string };
};

function trimmed(value?: string): string {
  return value?.trim() ?? "";
}

export function taskAssignedRoleOptions(roleView: CoordinatorRoleViewLike, { canAssignAnyRole }: { canAssignAnyRole: boolean }): CoordinatorRole[] {
  if (canAssignAnyRole) return [...COORDINATOR_ROLES];
  const ownRole = canonicalCoordinatorRole(roleView.role);
  return ownRole ? [ownRole] : [];
}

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
    ...(assignToMe
      ? {
          ...(ownerRole ? { ownerRole } : {}),
          ownerName: roleView.assignment.coordinatorName,
        }
      : {}),
  };
}


export const COORDINATOR_ATTENDANCE_CHOICES = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late arrival" },
  { value: "absent", label: "Absent" },
] as const;

export type CoordinatorAttendanceChoice = (typeof COORDINATOR_ATTENDANCE_CHOICES)[number]["value"];

type AssignmentLifecycle = { attendanceStatus?: string; status?: string };

export function resolveOwnAttendanceStatus(
  assignment?: { attendanceStatus?: string } | null,
): string {
  return assignment?.attendanceStatus ?? "pending";
}

export function attendanceChoiceLabel(choice: CoordinatorAttendanceChoice | null): string | null {
  return COORDINATOR_ATTENDANCE_CHOICES.find((item) => item.value === choice)?.label ?? null;
}

export function isReplacedAssignment(assignment?: AssignmentLifecycle | null): boolean {
  if (!assignment) return false;
  return assignment.attendanceStatus === "replaced" || assignment.status === "replaced";
}

export function canMarkOwnAttendance({
  assignment,
  busy,
  attendanceBusy = false,
  windowOpen,
}: {
  assignment?: AssignmentLifecycle | null;
  busy: boolean;
  attendanceBusy?: boolean;
  windowOpen: boolean;
}): boolean {
  if (!assignment || busy || attendanceBusy || !windowOpen) return false;
  return !isReplacedAssignment(assignment);
}

export function recordedAttendanceLabel(attendanceStatus: string): string | null {
  return COORDINATOR_ATTENDANCE_CHOICES.find((item) => item.value === attendanceStatus)?.label ?? null;
}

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

export function requiresAttendanceConfirmation(choice: CoordinatorAttendanceChoice): boolean {
  return choice === "absent";
}

export function buildCoordinatorAttendanceInput(
  choice: CoordinatorAttendanceChoice,
): UpdateCoordinatorAttendanceInput {
  return { status: choice, notes: "" };
}


const DAY_MS = 24 * 60 * 60 * 1000;

export function isIngressOrEgressRole(role?: string | null): boolean {
  return /ingress|egress/i.test(role ?? "");
}

export function isOperatorEligibleAssignment(assignment: { status?: string; coordinatorId?: string | null }): boolean {
  return Boolean(assignment.coordinatorId) && isCoordinatorAssignmentActive(assignment) && assignment.status !== "declined";
}

export function activeAssignmentForRole<T extends { coordinatorId?: string | null; role: string; status?: string }>(
  assignments: T[],
  coordinatorId: string,
  role: string,
): T | undefined {
  return assignments.find((a) => a.coordinatorId === coordinatorId && canonicalCoordinatorRole(a.role) === role && isCoordinatorAssignmentActive(a));
}

export function otherActiveRoleAssignment<T extends { coordinatorId?: string | null; role: string; status?: string }>(
  assignments: T[],
  coordinatorId: string,
  role: string,
): T | undefined {
  return assignments.find((a) => a.coordinatorId === coordinatorId && canonicalCoordinatorRole(a.role) !== role && isCoordinatorAssignmentActive(a));
}

export function canCoordinatorUpdateTask(
  task: { assignedRole: string; ownerName?: string | null },
  view: { role: string; isDesignatedOperator?: boolean; assignment: { coordinatorName: string } },
): boolean {
  return Boolean(view.isDesignatedOperator) || isCoordinatorsOwnTask(task, view);
}

export function isCoordinatorsOwnTask(
  task: { assignedRole: string; ownerName?: string | null },
  view: { role: string; assignment: { coordinatorName: string } },
): boolean {
  const owner = trimmed(task.ownerName ?? undefined);
  const ownedByAnother = owner !== "" && !sameCoordinatorName(owner, view.assignment.coordinatorName);
  return sameCoordinatorName(task.assignedRole, view.role) && !ownedByAnother;
}

export function delegatedAttendanceTargets<T extends { id: string; status?: string }>(assignments: T[], ownAssignmentId: string): T[] {
  return assignments.filter((item) => item.id !== ownAssignmentId && isCoordinatorAssignmentActive(item));
}

const SUPPLIER_SITE_STEPS = [
  { status: "arrived", label: "Arrived" },
  { status: "set_up_ready", label: "Set up and ready" },
  { status: "done_leaving", label: "Done and leaving" },
] as const;

export type SupplierSiteStep = (typeof SUPPLIER_SITE_STEPS)[number];

export function nextSupplierSiteStep(supplier: { readinessStatus?: string; eventDayStatus?: string }): SupplierSiteStep | null {
  if (supplier.readinessStatus !== "confirmed") return null;
  const index = SUPPLIER_SITE_STEPS.findIndex((step) => step.status === supplier.eventDayStatus);
  return SUPPLIER_SITE_STEPS[index + 1] ?? null;
}

type SupplierSiteFacts = { readinessStatus?: string; eventDayStatus?: string; verificationStatus?: string };

export type SupplierSiteAction = { kind: "step"; step: SupplierSiteStep } | { kind: "verify" } | { kind: "dispute" };

export type SupplierSiteState = {
  label: string;
  tone: "success" | "attention" | "danger" | "muted";
  primary: SupplierSiteAction | null;
  more: SupplierSiteAction[];
  needsYou: boolean;
};

function siteChecks(supplier: SupplierSiteFacts, onSite: boolean): SupplierSiteAction[] {
  if (!onSite) return [];
  const checks: SupplierSiteAction[] = [];
  if (supplier.verificationStatus !== "verified") checks.push({ kind: "verify" });
  if (supplier.verificationStatus !== "disputed") checks.push({ kind: "dispute" });
  return checks;
}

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

export function confirmedSupplierChecks<T extends { assignmentStatus?: string }>(suppliers: T[]): T[] {
  return suppliers.filter((supplier) => supplier.assignmentStatus === "confirmed");
}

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

export function resolveCoordinatorTaskRole(selected: string, ownRole?: string, allowed?: readonly CoordinatorRole[]): CoordinatorRole {
  const role = canonicalCoordinatorRole(selected) || canonicalCoordinatorRole(ownRole) || GENERAL_COORDINATOR;
  return !allowed?.length || allowed.includes(role) ? role : allowed[0];
}

export function coordinatorRoleDataStatus(status: string, hasRoleView: boolean) {
  if (status === "loading") return "loading";
  if (status === "error") return "unavailable";
  return hasRoleView ? "ready" : "pending";
}

export function isCoordinatorAttendanceOpen(eventDate: string | undefined, todayKey: string): boolean {
  return Boolean(eventDate) && isWithinCoordinatorAttendanceWindow(eventDate ?? "", todayKey);
}
