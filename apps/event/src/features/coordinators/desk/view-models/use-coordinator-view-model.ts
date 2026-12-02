"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { prismCalendarDateKey, selectCoordinatorFocusEventId } from "@prism/types";
import type { EventSession } from "@/app/lib/session";
import { useEventDayLiveUpdates } from "@/features/live-ops/workspace";
import {
  canonicalCoordinatorRole,
  createEventDayTaskSchema,
  createEventTaskReassignmentSchema,
  createUrgentIssueSchema,
  coordinatorAssignmentAcknowledgementSchema,
  withdrawCoordinatorAssignmentSchema,
  parseContract,
  blockEventDayTaskSchema,
  updateCoordinatorAttendanceSchema,
  updateEventDayTaskSchema,
  reportSupplierSiteStatusSchema,
  logEventClearanceSchema,
  type LogEventClearanceInput,
  verifySupplierStatusSchema,
  type CreateEventTaskReassignmentInput,
  type CoordinatorRole,
  type PrismCoordinatorRoleView,
  type PrismCoordinatorWorkspace,
  type PrismEvent,
} from "@prism/types";
import {
  acknowledgeAndRefreshRoleView,
  acknowledgeCoordinatorAssignment,
  withdrawAndRefreshWorkspace,
  createTaskAndRefreshRoleView,
  createUrgentIssueAndRefreshRoleView,
  requestTaskReassignmentAndRefreshRoleView,
  loadCoordinatorRoleView,
  markAttendanceAndRefreshRoleView,
  updateOwnTaskAndRefreshRoleView,
  blockOwnTaskAndRefreshRoleView,
  unblockOwnTaskAndRefreshRoleView,
  updateDelegatedAttendanceAndRefreshRoleView,
  reportSupplierStatusAndRefreshRoleView,
  resolveIssueAndRefreshRoleView,
  logClearanceAndRefreshRoleView,
  takeIssueAndRefreshRoleView,
  escalateIssueAndRefreshRoleView,
  verifySupplierStatusAndRefreshRoleView,
} from "../use-cases/coordinator-desk-actions";
import { useCoordinatorRoleViewSource } from "./use-coordinator-role-view-source";
import {
  coordinatorRoleDataStatus,
  resolveCoordinatorTaskRole,
  attendanceChoiceLabel,
  buildCoordinatorAttendanceInput,
  buildCoordinatorIssueInput,
  buildCoordinatorTaskInput,
  canConfirmPendingAttendance,
  canMarkOwnAttendance,
  isCoordinatorAssignmentActive,
  isAttendanceChoiceDisabled,
  isRegistrationCoordinatorRole,
  isIngressOrEgressRole,
  isReplacedAssignment,
  isTaskOutsideOwnQueue,
  pickActiveAssignment,
  requiresAttendanceConfirmation,
  resolveOwnAttendanceStatus,
  sameCoordinatorName,
  taskAssignedRoleOptions,
  shouldPreserveRoleViewOnAcknowledgeFailure,
  COORDINATOR_ATTENDANCE_CHOICES,
  isCoordinatorAttendanceOpen,
  type CoordinatorAttendanceChoice,
} from "../model/coordinators-desk-rules";
import { coordinatorTaskLoggingBlockedCopy } from "../model/coordinator-view-copy";

export type CoordinatorViewStatus = "idle" | "loading" | "success" | "error";

export type AssignmentTarget = { eventId: string; assignmentId: string };

/**
 * The coordinator's assignments and the event in focus: the one they picked, or the next upcoming assigned event
 * instead of asking them to pick one. Only an event with an active assignment can be in focus.
 */
function coordinatorFocus(state: PrismCoordinatorWorkspace, name: string, selectedEventId: string | null) {
  const assignments = state.assignments.filter((item) => sameCoordinatorName(item.coordinatorName, name));
  const activeAssignments = assignments.filter(isCoordinatorAssignmentActive);
  const activeEventIds = new Set(activeAssignments
    .filter((item) => state.events.some((event) => event.id === item.eventId && !event.archived))
    .map((item) => item.eventId));
  const defaultEventId = selectCoordinatorFocusEventId(state.events.filter((event) => activeEventIds.has(event.id)), prismCalendarDateKey());
  const defaultAssignment = defaultEventId
    ? pickActiveAssignment(activeAssignments.filter((item) => item.eventId === defaultEventId))
    : undefined;
  const eventId = selectedEventId ?? defaultAssignment?.eventId;
  const event = activeAssignments.some((item) => item.eventId === eventId)
    ? state.events.find((item) => item.id === eventId)
    : undefined;
  const assignment = pickActiveAssignment(assignments.filter((item) => item.eventId === event?.id));
  return { assignments, event, assignment, activeEventIds, defaultEventId: defaultAssignment?.eventId };
}

export function useCoordinatorViewModel({
  session,
  state,
  onRefresh,
}: {
  session: EventSession;
  state: PrismCoordinatorWorkspace;
  onRefresh: () => Promise<void>;
}) {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const { assignments, event, assignment, activeEventIds, defaultEventId } = coordinatorFocus(state, session.name, selectedEventId);
  const readOnly = Boolean(event?.archived);
  // Same rule the API enforces on coordinator marks: the day before through the day after the event, Manila time.
  const attendanceWindowOpen = isCoordinatorAttendanceOpen(event?.eventDate, prismCalendarDateKey());
  const activeDraft = event?.floorPlanDrafts?.find((draft) => draft.eventId === event.id && draft.isActive);
  const [busy, setBusy] = useState(false);
  const [roleView, setRoleView] = useState<PrismCoordinatorRoleView | null>(null);
  const [roleViewStatus, setRoleViewStatus] = useState<CoordinatorViewStatus>("idle");
  const [roleViewError, setRoleViewError] = useState<string | null>(null);
  // EP-11-S02: per-flow state. Deliberately NOT reusing busy or roleViewError,
  // which carry PA-285 and PA-294.
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [issueBusy, setIssueBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskRole, setTaskRole] = useState<CoordinatorRole | "">("");
  const [taskPriority, setTaskPriority] = useState("normal");
  const [taskNotes, setTaskNotes] = useState("");
  const [taskDueAt, setTaskDueAt] = useState("");
  const [taskAssignToMe, setTaskAssignToMe] = useState(false);
  const [issueTitle, setIssueTitle] = useState("");
  const [issueSeverity, setIssueSeverity] = useState("high");
  const [issueAffectedArea, setIssueAffectedArea] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [issueSlaDueAt, setIssueSlaDueAt] = useState("");
  const [issueAssignToMe, setIssueAssignToMe] = useState(false);
  const [reassignmentBusy, setReassignmentBusy] = useState(false);
  const [reassignmentError, setReassignmentError] = useState<string | null>(null);
  const [operatorBusy, setOperatorBusy] = useState(false);
  const [operatorError, setOperatorError] = useState<string | null>(null);
  const [supplierBusy, setSupplierBusy] = useState(false);
  const [supplierError, setSupplierError] = useState<string | null>(null);
  // EP-11-S03: per-flow state, same reasoning as the S02 task and issue flows.
  const [attendanceBusy, setAttendanceBusy] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [pendingAttendanceChoice, setPendingAttendanceChoice] =
    useState<CoordinatorAttendanceChoice | null>(null);

  const activeEventIdRef = useRef<string | null>(event?.id ?? null);
  useEffect(() => {
    activeEventIdRef.current = event?.id ?? null;
  }, [event?.id]);

  const roleViewSource = useCoordinatorRoleViewSource(selectedEventId === null, event?.id);

  useEffect(() => {
    if (!event?.id) {
      setRoleView(null);
      setRoleViewStatus("idle");
      setRoleViewError(null);
      return;
    }
    if (roleViewSource.kind === "focus") {
      setRoleView(roleViewSource.view);
      setRoleViewStatus("success");
      setRoleViewError(null);
      return;
    }
    if (roleViewSource.kind === "error") {
      setRoleView(null);
      setRoleViewStatus("error");
      setRoleViewError(roleViewSource.message);
      return;
    }

    let alive = true;
    setRoleView(null);
    setRoleViewStatus("loading");
    setRoleViewError(null);
    if (roleViewSource.kind === "wait") return;
    loadCoordinatorRoleView(session, event.id)
      .then((next) => {
        if (!alive) return;
        setRoleView(next);
        setRoleViewStatus("success");
      })
      .catch((err) => {
        if (!alive) return;
        setRoleView(null);
        setRoleViewStatus("error");
        setRoleViewError(err instanceof Error ? err.message : "Unable to load role-safe event data.");
      });

    return () => {
      alive = false;
    };
  }, [event?.id, roleViewSource, session.email, session.name]);

  const refreshRoleView = useCallback(async () => {
    const eventId = event?.id;
    if (!eventId) return;
    try {
      const next = await loadCoordinatorRoleView(session, eventId);
      if (activeEventIdRef.current !== eventId) return;
      setRoleView(next);
      setRoleViewStatus("success");
      setRoleViewError(null);
    } catch {
      // Keep the last role-safe data visible during a temporary network failure.
    }
  }, [event?.id, session.email, session.name]);

  useEventDayLiveUpdates({
    enabled: Boolean(event?.id),
    refresh: refreshRoleView,
    refreshOnEnable: false,
  });

  // The API lets only the designated operator give a task another role; everyone else logs for their own role, and a
  // coordinator whose role is outside the catalog cannot log tasks at all.
  const taskRoleOptions = roleView ? taskAssignedRoleOptions(roleView, { canAssignAnyRole: Boolean(roleView.isDesignatedOperator) }) : [];
  const taskRoleChoice = resolveCoordinatorTaskRole(taskRole, roleView?.role, taskRoleOptions);
  const taskLoggingBlocked = roleView && !taskRoleOptions.length ? coordinatorTaskLoggingBlockedCopy(roleView.role) : null;

  // HIDE half: once the assignment can no longer be marked — replaced by PMCM,
  // or gone from the workspace entirely — drop any open confirm prompt so it
  // cannot be tapped against stale state. Paired with the submit-time re-check
  // in confirmAttendance, which is the guarantee; this is the render concern.
  const attendanceAssignmentUsable = canMarkOwnAttendance({ assignment, busy: readOnly, windowOpen: attendanceWindowOpen });
  useEffect(() => {
    if (!attendanceAssignmentUsable) setPendingAttendanceChoice(null);
  }, [attendanceAssignmentUsable]);

  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const selectedTarget: AssignmentTarget | null = event && assignment ? { eventId: event.id, assignmentId: assignment.id } : null;
  const writableTarget = (target: AssignmentTarget | null): target is AssignmentTarget =>
    Boolean(target && isWritableCoordinatorEvent(state.events.find((item) => item.id === target.eventId)));

  /** Confirms or declines any of the coordinator's assignments; the open event's data reloads when it is that one. */
  async function answer(target: AssignmentTarget | null, decision: "acknowledged" | "declined", reason?: string) {
    if (!writableTarget(target)) return;
    const input = parseContract(coordinatorAssignmentAcknowledgementSchema, { decision, reason }, "Coordinator assignment acknowledgement");
    setBusy(true);
    setAssignmentError(null);
    try {
      if (target.eventId !== event?.id) {
        await acknowledgeCoordinatorAssignment(target.eventId, target.assignmentId, input);
      } else {
        setRoleViewStatus("loading");
        setRoleViewError(null);
        try {
          setRoleView(await acknowledgeAndRefreshRoleView({ session, eventId: target.eventId, assignmentId: target.assignmentId, input }));
          setRoleViewStatus("success");
        } catch (err) {
          if (!shouldPreserveRoleViewOnAcknowledgeFailure()) setRoleView(null);
          setRoleViewStatus("error");
          setRoleViewError(err instanceof Error ? err.message : "Unable to refresh role-safe event data.");
        }
      }
      await onRefresh();
    } catch (err) {
      setAssignmentError(err instanceof Error ? err.message : "Unable to answer this assignment.");
    } finally {
      setBusy(false);
    }
  }

  /** Withdraws from any of the coordinator's assignments, with the reason PMCM needs to find a replacement. */
  async function withdraw(target: AssignmentTarget | null, reason: string) {
    if (!writableTarget(target)) return;
    const input = parseContract(withdrawCoordinatorAssignmentSchema, { reason }, "Coordinator assignment withdrawal");
    setBusy(true);
    setAssignmentError(null);
    try {
      await withdrawAndRefreshWorkspace({ session, eventId: target.eventId, assignmentId: target.assignmentId, input });
      await onRefresh();
    } catch (err) {
      setAssignmentError(err instanceof Error ? err.message : "Unable to withdraw this assignment.");
    } finally {
      setBusy(false);
    }
  }

  async function logTask(): Promise<boolean> {
    if (!isWritableCoordinatorEvent(event) || !roleView) return false;
    if (taskLoggingBlocked) {
      setTaskError(taskLoggingBlocked);
      return false;
    }
    setTaskBusy(true);
    setTaskError(null);
    try {
      const input = parseContract(
        createEventDayTaskSchema,
        buildCoordinatorTaskInput({
          title: taskTitle,
          assignedRole: taskRoleChoice,
          priority: taskPriority,
          notes: taskNotes,
          dueAt: taskDueAt,
          assignToMe: taskAssignToMe,
          roleView,
        }),
        "Create coordinator task",
      );
      const next = await createTaskAndRefreshRoleView({
        session,
        eventId: event.id,
        input,
      });
      setRoleView(next);
      setTaskTitle("");
      setTaskNotes("");
      setTaskDueAt("");
      return true;
    } catch (err) {
      // PA-294: do NOT setRoleView(null) here. A failed submission must not
      // blank the coordinator screen mid-event.
      setTaskError(err instanceof Error ? err.message : "Unable to log the task.");
      return false;
    } finally {
      setTaskBusy(false);
    }
  }

  /** Reports the issue in the form, or the one passed in by the quick report, which fills its own fields in one go. */
  async function logUrgentIssue(quick?: CoordinatorQuickIssue): Promise<boolean> {
    if (!isWritableCoordinatorEvent(event)) return false;
    if (!roleView) {
      setIssueError("Your event is still loading. Try again in a moment; what you entered is kept.");
      return false;
    }
    setIssueBusy(true);
    setIssueError(null);
    try {
      const input = parseContract(
        createUrgentIssueSchema,
        buildCoordinatorIssueInput({
          title: quick?.title ?? issueTitle,
          severity: quick?.severity ?? issueSeverity,
          affectedArea: quick?.affectedArea ?? issueAffectedArea,
          description: quick?.description ?? issueDescription,
          slaDueAt: issueSlaDueAt,
          assignToMe: issueAssignToMe,
          roleView,
        }),
        "Create coordinator urgent issue",
      );
      const next = await createUrgentIssueAndRefreshRoleView({
        session,
        eventId: event.id,
        input,
      });
      setRoleView(next);
      setIssueTitle("");
      setIssueAffectedArea("");
      setIssueDescription("");
      setIssueSlaDueAt("");
      return true;
    } catch (err) {
      // PA-294: same constraint as logTask.
      setIssueError(err instanceof Error ? err.message : "Unable to log the urgent issue.");
      return false;
    } finally {
      setIssueBusy(false);
    }
  }

  async function requestReassignment(taskId: string, values: CreateEventTaskReassignmentInput) {
    if (!isWritableCoordinatorEvent(event) || !roleView?.isDesignatedOperator) return;
    setReassignmentBusy(true);
    setReassignmentError(null);
    try {
      const input = parseContract(
        createEventTaskReassignmentSchema,
        values,
        "Task reassignment request",
      );
      setRoleView(
        await requestTaskReassignmentAndRefreshRoleView({ session, eventId: event.id, taskId, input }),
      );
    } catch (err) {
      setReassignmentError(err instanceof Error ? err.message : "Unable to request task reassignment.");
    } finally {
      setReassignmentBusy(false);
    }
  }

  async function updateTaskStatus(taskId: string, status: string) {
    if (!isWritableCoordinatorEvent(event)) return;
    setTaskBusy(true);
    setTaskError(null);
    try {
      const input = parseContract(updateEventDayTaskSchema, { status }, "Coordinator task update");
      setRoleView(await updateOwnTaskAndRefreshRoleView({ session, eventId: event.id, taskId, input }));
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Unable to update this task.");
    } finally { setTaskBusy(false); }
  }

  async function blockTask(taskId: string, reason: string) {
    if (!isWritableCoordinatorEvent(event)) return;
    setTaskBusy(true);
    setTaskError(null);
    try {
      const input = parseContract(blockEventDayTaskSchema, { reason }, "Onsite task blocker");
      setRoleView(await blockOwnTaskAndRefreshRoleView({ session, eventId: event.id, taskId, input }));
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Unable to block this task.");
    } finally { setTaskBusy(false); }
  }

  async function unblockTask(taskId: string) {
    if (!isWritableCoordinatorEvent(event)) return;
    setTaskBusy(true);
    setTaskError(null);
    try {
      setRoleView(await unblockOwnTaskAndRefreshRoleView({ session, eventId: event.id, taskId }));
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Unable to unblock this task.");
    } finally { setTaskBusy(false); }
  }

  async function updateDelegatedAttendance(assignmentId: string, status: string) {
    if (!isWritableCoordinatorEvent(event) || !roleView?.canMarkDelegatedAttendance) return;
    setOperatorBusy(true);
    setOperatorError(null);
    try {
      const notes = roleView.isDesignatedOperator ? "Updated by the designated event operator." : "Logged at the door by the ingress and egress staff.";
      const input = parseContract(updateCoordinatorAttendanceSchema, { status, notes }, "Coordinator attendance update");
      setRoleView(await updateDelegatedAttendanceAndRefreshRoleView({ session, eventId: event.id, assignmentId, input }));
    } catch (error) { setOperatorError(error instanceof Error ? error.message : "Unable to update coordinator attendance."); }
    finally { setOperatorBusy(false); }
  }

  async function verifySupplier(requestId: string, verificationStatus: "verified" | "disputed", note = "") {
    if (!isWritableCoordinatorEvent(event) || !(roleView?.isDesignatedOperator || isIngressOrEgressRole(roleView?.role))) return;
    setSupplierBusy(true);
    setSupplierError(null);
    try {
      const input = parseContract(verifySupplierStatusSchema, {
        verificationStatus,
        notes: note.trim() || (verificationStatus === "verified" ? "Supplier setup confirmed on site." : "Supplier setup disputed on site; PMCM follow-up required."),
      }, "Supplier setup verification");
      setRoleView(await verifySupplierStatusAndRefreshRoleView({ session, eventId: event.id, requestId, input }));
    } catch (error) { setSupplierError(error instanceof Error ? error.message : "Unable to update supplier setup status."); }
    finally { setSupplierBusy(false); }
  }

  /** UAT 10.4: the ingress and egress staff and the operator log asset returns and venue clearance. */
  async function logClearance(input: LogEventClearanceInput): Promise<boolean> {
    if (!isWritableCoordinatorEvent(event) || !(roleView?.isDesignatedOperator || isIngressOrEgressRole(roleView?.role))) return false;
    setOperatorBusy(true);
    setOperatorError(null);
    try {
      const parsed = parseContract(logEventClearanceSchema, input, "Asset return or venue clearance");
      setRoleView(await logClearanceAndRefreshRoleView({ session, eventId: event.id, input: parsed }));
      return true;
    } catch (error) {
      setOperatorError(error instanceof Error ? error.message : "Unable to log this entry.");
      return false;
    } finally { setOperatorBusy(false); }
  }

  /** UAT 10.3: a coordinator takes an open issue in their own role; the operator still resolves it. */
  async function takeIssue(issueId: string) {
    if (!isWritableCoordinatorEvent(event) || !assignment || roleView?.isDesignatedOperator) return;
    setOperatorBusy(true);
    setOperatorError(null);
    try {
      setRoleView(await takeIssueAndRefreshRoleView({ session, eventId: event.id, issueId, ownerName: assignment.coordinatorName }));
    } catch (error) { setOperatorError(error instanceof Error ? error.message : "Unable to take this issue."); }
    finally { setOperatorBusy(false); }
  }

  /** UAT 10.3: only the designated event day operator resolves (with a note) or escalates an issue from here. */
  async function resolveIssue(issueId: string, resolution: string) {
    if (!isWritableCoordinatorEvent(event) || !roleView?.isDesignatedOperator) return;
    setOperatorBusy(true);
    setOperatorError(null);
    try {
      setRoleView(await resolveIssueAndRefreshRoleView({ session, eventId: event.id, issueId, resolution }));
    } catch (error) { setOperatorError(error instanceof Error ? error.message : "Unable to resolve the issue."); }
    finally { setOperatorBusy(false); }
  }

  async function escalateIssue(issueId: string, severity: string, title: string) {
    if (!isWritableCoordinatorEvent(event) || !roleView?.isDesignatedOperator) return;
    setOperatorBusy(true);
    setOperatorError(null);
    try {
      const input = { escalationLevel: severity === "critical" ? "critical" : "pmcm", notes: `Escalated by the event day operator: ${title}` };
      setRoleView(await escalateIssueAndRefreshRoleView({ session, eventId: event.id, issueId, input }));
    } catch (error) { setOperatorError(error instanceof Error ? error.message : "Unable to escalate the issue."); }
    finally { setOperatorBusy(false); }
  }

  async function reportSupplierStatus(requestId: string, status: "arrived" | "set_up_ready" | "done_leaving", note = "") {
    if (!isWritableCoordinatorEvent(event) || !(roleView?.isDesignatedOperator || isIngressOrEgressRole(roleView?.role))) return;
    setSupplierBusy(true);
    setSupplierError(null);
    try {
      const input = parseContract(reportSupplierSiteStatusSchema, {
        status,
        notes: note.trim() || undefined,
      }, "Supplier site status");
      setRoleView(await reportSupplierStatusAndRefreshRoleView({ session, eventId: event.id, requestId, input }));
    } catch (error) { setSupplierError(error instanceof Error ? error.message : "Unable to report the supplier status."); }
    finally { setSupplierBusy(false); }
  }

  async function submitAttendance(choice: CoordinatorAttendanceChoice) {
    if (!isWritableCoordinatorEvent(event) || !assignment) return;
    setAttendanceBusy(true);
    setAttendanceError(null);
    try {
      const input = parseContract(
        updateCoordinatorAttendanceSchema,
        buildCoordinatorAttendanceInput(choice),
        "Update coordinator attendance",
      );
      const next = await markAttendanceAndRefreshRoleView({
        session,
        eventId: event.id,
        assignmentId: assignment.id,
        input,
      });
      setRoleView(next);
      // The badge and summary read attendanceStatus off the workspace prop, not
      // off roleView, so the workspace must refresh too or the visible status
      // stays stale. acknowledge() does the same.
      await onRefresh();
    } catch (err) {
      // PA-294: do NOT setRoleView(null) here. A failed mark must not blank the
      // coordinator screen mid-event.
      setAttendanceError(err instanceof Error ? err.message : "Unable to update your attendance.");
    } finally {
      setAttendanceBusy(false);
    }
  }

  function markAttendance(choice: CoordinatorAttendanceChoice) {
    if (readOnly || !attendanceWindowOpen) return;
    setAttendanceError(null);
    // Picking any choice clears a pending confirm first, so an unconfirmed
    // Absent cannot survive into a later pick.
    setPendingAttendanceChoice(null);
    if (requiresAttendanceConfirmation(choice)) {
      setPendingAttendanceChoice(choice);
      return;
    }
    void submitAttendance(choice);
  }

  function confirmAttendance() {
    const choice = pendingAttendanceChoice;
    setPendingAttendanceChoice(null);
    if (!choice) return;
    // REJECT half: re-check assignment state at submit time. The prompt may have
    // outlived the assignment it was opened against (PMCM replacement, role-view
    // refresh), and hiding it is a render concern that can lose that race.
    if (!canConfirmPendingAttendance({ assignment, pendingChoice: choice, busy: attendanceBusy, windowOpen: attendanceWindowOpen })) {
      return;
    }
    void submitAttendance(choice);
  }

  function cancelAttendance() {
    setPendingAttendanceChoice(null);
  }

  function selectEvent(eventId: string | null) {
    if (eventId === selectedEventId) return;
    if ((eventId ?? defaultEventId) === event?.id) {
      setSelectedEventId(eventId);
      return;
    }
    setRoleView(null);
    setRoleViewStatus("loading");
    setRoleViewError(null);
    setSelectedEventId(eventId);
  }

  // PA-299 lives in the model, with its own test, so the rule cannot drift back
  // into the acknowledgment vocabulary here.
  const attendanceStatus = resolveOwnAttendanceStatus(assignment);
  const attendanceCanMark = canMarkOwnAttendance({ assignment, busy: busy || readOnly, attendanceBusy, windowOpen: attendanceWindowOpen });
  const pendingAttendanceLabel = attendanceChoiceLabel(pendingAttendanceChoice);

  return {
    status: roleViewStatus,
    assignments,
    /** Events the coordinator is actively assigned to and that are not archived. */
    assignedEvents: state.events.filter((item) => activeEventIds.has(item.id)),
    assignment,
    event,
    readOnly,
    activeDraft,
    busy,
    roleView,
    refreshRoleView,
    roleViewLoading: roleViewStatus === "loading",
    roleViewError,
    roleDataStatus: coordinatorRoleDataStatus(roleViewStatus, Boolean(roleView)),
    selectedEventId,
    registrationRole: isCoordinatorAssignmentActive(assignment ?? {}) && isRegistrationCoordinatorRole(assignment?.role),
    // Bound so views can pass it straight to onClick without the click event becoming the decision.
    acknowledge: () => answer(selectedTarget, "acknowledged"),
    decline: (reason: string) => answer(selectedTarget, "declined", reason),
    withdraw: (reason: string) => withdraw(selectedTarget, reason),
    answerAssignment: answer,
    withdrawAssignment: withdraw,
    assignmentError,
    selectEvent,
    taskForm: {
      title: taskTitle,
      setTitle: setTaskTitle,
      role: taskRoleChoice,
      setRole: (value: string) => setTaskRole(canonicalCoordinatorRole(value) ?? ""),
      priority: taskPriority,
      setPriority: setTaskPriority,
      notes: taskNotes,
      setNotes: setTaskNotes,
      dueAt: taskDueAt,
      setDueAt: setTaskDueAt,
      assignToMe: taskAssignToMe,
      setAssignToMe: setTaskAssignToMe,
      roleOptions: taskRoleOptions,
      blockedReason: taskLoggingBlocked,
      routesAway: roleView
        ? isTaskOutsideOwnQueue({
            assignedRole: taskRoleChoice,
            ownRole: roleView.role,
            assignToMe: taskAssignToMe,
          })
        : false,
      busy: taskBusy,
      error: taskError,
      submit: logTask,
    },
    issueForm: {
      title: issueTitle,
      setTitle: setIssueTitle,
      severity: issueSeverity,
      setSeverity: setIssueSeverity,
      affectedArea: issueAffectedArea,
      setAffectedArea: setIssueAffectedArea,
      description: issueDescription,
      setDescription: setIssueDescription,
      slaDueAt: issueSlaDueAt,
      setSlaDueAt: setIssueSlaDueAt,
      assignToMe: issueAssignToMe,
      setAssignToMe: setIssueAssignToMe,
      busy: issueBusy,
      error: issueError,
      submit: logUrgentIssue,
    },
    reassignment: {
      busy: reassignmentBusy,
      error: reassignmentError,
      request: requestReassignment,
    },
    taskActions: { busy: taskBusy, error: taskError, updateStatus: updateTaskStatus, blockTask, unblockTask },
    operatorActions: {
      busy: operatorBusy,
      error: operatorError,
      supplierBusy,
      supplierError,
      updateAttendance: updateDelegatedAttendance,
      verifySupplier,
      reportSupplierStatus,
      resolveIssue,
      escalateIssue,
      logClearance,
      takeIssue,
    },
    attendanceStatus,
    attendanceForm: {
      status: attendanceStatus,
      choices: COORDINATOR_ATTENDANCE_CHOICES,
      canMark: attendanceCanMark,
      windowOpen: attendanceWindowOpen,
      markedAt: assignment?.attendanceMarkedAt ?? null,
      hasAssignment: Boolean(assignment),
      replaced: isReplacedAssignment(assignment),
      isDisabled: (choice: CoordinatorAttendanceChoice) =>
        isAttendanceChoiceDisabled({
          choice,
          attendanceStatus,
          canMark: attendanceCanMark,
        }),
      pendingChoice: pendingAttendanceChoice,
      pendingChoiceLabel: pendingAttendanceLabel,
      busy: attendanceBusy,
      error: attendanceError,
      mark: markAttendance,
      confirm: confirmAttendance,
      cancel: cancelAttendance,
    },
  };
}

/** What the quick report sends: its own title, severity, area and note, instead of the form's. */
export type CoordinatorQuickIssue = { title: string; severity: string; affectedArea: string; description: string };

function isWritableCoordinatorEvent(event: PrismEvent | undefined): event is PrismEvent {
  return Boolean(event && !event.archived);
}
