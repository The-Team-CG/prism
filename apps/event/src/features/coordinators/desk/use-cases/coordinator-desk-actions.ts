import type { EventSession } from "@/app/lib/session";
import type {
  BlockEventDayTaskInput,
  CreateEventDayTaskInput,
  CreateEventTaskReassignmentInput,
  CreateUrgentIssueInput,
  EscalateLiveOpsInput,
  LogEventClearanceInput,
  CoordinatorAssignmentAcknowledgementInput,
  DecideEventTaskReassignmentInput,
  UpdateCoordinatorAttendanceInput,
  UpdateEventDayTaskInput,
  ReportSupplierSiteStatusInput,
  VerifySupplierStatusInput,
  WithdrawCoordinatorAssignmentInput,
} from "@prism/types";
import { coordinatorsRepository } from "../data/coordinators-repository";

export async function loadCoordinatorRoleView(session: EventSession, eventId: string) {
  return coordinatorsRepository.loadRoleView(eventId);
}

export async function acknowledgeCoordinatorAssignment(
  eventId: string,
  assignmentId: string,
  input: CoordinatorAssignmentAcknowledgementInput = { decision: "acknowledged" },
) {
  return coordinatorsRepository.acknowledge(eventId, assignmentId, input);
}

export async function acknowledgeAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  assignmentId: string;
  input?: CoordinatorAssignmentAcknowledgementInput;
}) {
  await acknowledgeCoordinatorAssignment(input.eventId, input.assignmentId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function withdrawAndRefreshWorkspace(input: {
  session: EventSession;
  eventId: string;
  assignmentId: string;
  input: WithdrawCoordinatorAssignmentInput;
}) {
  await coordinatorsRepository.withdraw(input.eventId, input.assignmentId, input.input);
}

export async function createTaskAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  input: CreateEventDayTaskInput;
}) {
  await coordinatorsRepository.createEventDayTask(input.eventId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function createUrgentIssueAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  input: CreateUrgentIssueInput;
}) {
  await coordinatorsRepository.createUrgentIssue(input.eventId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function requestTaskReassignmentAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  taskId: string;
  input: CreateEventTaskReassignmentInput;
}) {
  await coordinatorsRepository.requestTaskReassignment(input.eventId, input.taskId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function decideTaskReassignmentAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  requestId: string;
  input: DecideEventTaskReassignmentInput;
}) {
  await coordinatorsRepository.decideTaskReassignment(input.eventId, input.requestId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

// EP-11-S03: mirrors createTaskAndRefreshRoleView, plus assignmentId.
export async function markAttendanceAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  assignmentId: string;
  input: UpdateCoordinatorAttendanceInput;
}) {
  await coordinatorsRepository.updateOwnAttendance(
    input.eventId,
    input.assignmentId,
    input.input,
  );
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function blockOwnTaskAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  taskId: string;
  input: BlockEventDayTaskInput;
}) {
  await coordinatorsRepository.blockOwnTask(input.eventId, input.taskId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function unblockOwnTaskAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  taskId: string;
}) {
  await coordinatorsRepository.unblockOwnTask(input.eventId, input.taskId);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function updateOwnTaskAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  taskId: string;
  input: UpdateEventDayTaskInput;
}) {
  await coordinatorsRepository.updateOwnTask(input.eventId, input.taskId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function updateDelegatedAttendanceAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  assignmentId: string;
  input: UpdateCoordinatorAttendanceInput;
}) {
  await coordinatorsRepository.updateDelegatedAttendance(input.eventId, input.assignmentId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function verifySupplierStatusAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  requestId: string;
  input: VerifySupplierStatusInput;
}) {
  await coordinatorsRepository.verifySupplierStatus(input.eventId, input.requestId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function resolveIssueAndRefreshRoleView(input: { session: EventSession; eventId: string; issueId: string; resolution: string }) {
  await coordinatorsRepository.updateUrgentIssue(input.eventId, input.issueId, { status: "resolved", resolution: input.resolution });
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function takeIssueAndRefreshRoleView(input: { session: EventSession; eventId: string; issueId: string; ownerName: string }) {
  await coordinatorsRepository.updateUrgentIssue(input.eventId, input.issueId, { status: "assigned", ownerName: input.ownerName });
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function escalateIssueAndRefreshRoleView(input: { session: EventSession; eventId: string; issueId: string; input: EscalateLiveOpsInput }) {
  await coordinatorsRepository.escalateUrgentIssue(input.eventId, input.issueId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function logClearanceAndRefreshRoleView(input: { session: EventSession; eventId: string; input: LogEventClearanceInput }) {
  await coordinatorsRepository.logClearance(input.eventId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}

export async function reportSupplierStatusAndRefreshRoleView(input: {
  session: EventSession;
  eventId: string;
  requestId: string;
  input: ReportSupplierSiteStatusInput;
}) {
  await coordinatorsRepository.reportSupplierStatus(input.eventId, input.requestId, input.input);
  return loadCoordinatorRoleView(input.session, input.eventId);
}
