"use client";

import { useState, type FormEvent } from "react";
import { UserMinus, UsersRound } from "lucide-react";
import type { CreateEventTaskReassignmentInput, PrismCoordinatorAssignment, PrismCoordinatorRoleView } from "@prism/types";
import { canonicalCoordinatorRole, coordinatorRoleLabel } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { ConfirmDialog, FormDialog } from "@prism/ui/overlay";
import { cn } from "@/app/components/ui/utils";
import { TASK_BLOCK_REASONS } from "../../model/coordinator-shift";
import {
  COORDINATOR_ATTENDANCE_CHOICES,
  delegatedAttendanceTargets,
  isCoordinatorAssignmentActive,
  isIngressOrEgressRole,
  requiresAttendanceConfirmation,
  taskAssignedRoleOptions,
  type CoordinatorAttendanceChoice,
} from "../../model/coordinators-desk-rules";
import { FIELD_AREA, FIELD_LABEL } from "./coordinator-view-primitives";

export type CoordinatorReassignmentModel = {
  busy: boolean;
  error: string | null;
  request: (taskId: string, input: CreateEventTaskReassignmentInput) => void;
};

export type CoordinatorTaskActionsModel = {
  busy: boolean;
  error: string | null;
  updateStatus: (taskId: string, status: string) => void;
  blockTask: (taskId: string, reason: string) => void;
  unblockTask: (taskId: string) => void;
};

export type CoordinatorOperatorActionsModel = {
  busy: boolean;
  error: string | null;
  supplierBusy: boolean;
  supplierError: string | null;
  updateAttendance: (assignmentId: string, status: string) => void;
  verifySupplier: (requestId: string, verificationStatus: "verified" | "disputed", note?: string) => void;
  reportSupplierStatus: (requestId: string, status: "arrived" | "set_up_ready" | "done_leaving", note?: string) => void;
};

type RoleViewTask = PrismCoordinatorRoleView["tasks"][number];

/** Radix Select cannot take an empty-string item value, so "any coordinator" uses this sentinel. */
const ANY_OWNER_COORDINATOR = "__any_owner_coordinator__";

/**
 * Why a task is blocked: one tap on a ready-made reason ("Waiting on venue"), or "Other" for a typed one. Shown under
 * the task it blocks.
 */
export function CoordinatorBlockForm({ task, taskActions, onClose }: { task: RoleViewTask; taskActions: CoordinatorTaskActionsModel; onClose: () => void }) {
  const [other, setOther] = useState(false);
  const [reason, setReason] = useState("");

  function block(text: string) {
    if (!text.trim()) return;
    taskActions.blockTask(task.id, text.trim());
    onClose();
  }
  function confirmOther(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    block(reason);
  }

  return (
    <div role="group" aria-label="Why is this task blocked?" className="mt-2 grid gap-2">
      <p className="text-xs font-medium text-muted-foreground">What&apos;s stopping it?</p>
      <div className="flex flex-wrap gap-2">
        {TASK_BLOCK_REASONS.map((preset) => (
          <Button key={preset} type="button" size="sm" variant="outline" className="min-h-10" disabled={taskActions.busy} onClick={() => block(preset)}>{preset}</Button>
        ))}
        <Button type="button" size="sm" variant="ghost" className="min-h-10" aria-pressed={other} onClick={() => setOther((value) => !value)}>Other</Button>
        <Button type="button" size="sm" variant="ghost" className="min-h-10" onClick={onClose}>Cancel</Button>
      </div>
      {other ? (
        <form className="flex flex-wrap items-end gap-2" onSubmit={confirmOther}>
          <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium text-muted-foreground">
            What is stopping this task?
            <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} autoFocus className="h-11 rounded-md border border-border bg-background px-3 text-sm font-normal text-foreground" />
          </label>
          <Button type="submit" className="min-h-11" disabled={taskActions.busy || !reason.trim()}>Confirm blocked</Button>
        </form>
      ) : null}
    </div>
  );
}

/** The operator asks PMCM to move one task to another role, or to a named coordinator in it. */
export function ReassignTaskDialog({ task, roleView, reassignment, onClose }: {
  task: RoleViewTask | null;
  roleView: PrismCoordinatorRoleView;
  reassignment: CoordinatorReassignmentModel;
  onClose: () => void;
}) {
  const [toOwnerRole, setToOwnerRole] = useState("");
  const [toOwnerName, setToOwnerName] = useState("");
  const [reason, setReason] = useState("");
  // Picking the coordinator from the event's own roster keeps the name exactly as the API compares it.
  const owners = roleView.coordinatorAssignments.filter(
    (item) => isCoordinatorAssignmentActive(item) && (!toOwnerRole || item.role.toLowerCase() === toOwnerRole.toLowerCase()),
  );

  function close() {
    setToOwnerRole("");
    setToOwnerName("");
    setReason("");
    onClose();
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const role = canonicalCoordinatorRole(toOwnerRole);
    if (!task || !role) return;
    reassignment.request(task.id, { toOwnerRole: role, toOwnerName: toOwnerName || undefined, reason });
    close();
  }

  return (
    <FormDialog
      icon={UsersRound}
      open={task !== null}
      onOpenChange={(open) => { if (!open) close(); }}
      title="Reassign task"
      description={task ? `${task.title} · now ${task.ownerName || coordinatorRoleLabel(task.assignedRole)}` : undefined}
      submitLabel="Ask PMCM"
      footerHint="PMCM approves it."
      busy={reassignment.busy}
      canSubmit={Boolean(toOwnerRole && reason.trim())}
      dirty={Boolean(toOwnerRole || reason.trim())}
      onSubmit={submit}
    >
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className={FIELD_LABEL}>New owner role</span>
            <Select required value={toOwnerRole} onValueChange={(role) => { setToOwnerRole(role); setToOwnerName(""); }}>
              <SelectTrigger aria-label="New owner role" className="w-full min-w-0"><SelectValue placeholder="Choose a role" /></SelectTrigger>
              <SelectContent>
                {/* Only the designated operator reassigns, and may route a task to any role. */}
                {taskAssignedRoleOptions(roleView, { canAssignAnyRole: true }).map((role) => <SelectItem key={role} value={role}>{coordinatorRoleLabel(role)}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="grid gap-1.5">
            <span className={FIELD_LABEL}>Coordinator</span>
            <Select value={toOwnerName || ANY_OWNER_COORDINATOR} onValueChange={(name) => setToOwnerName(name === ANY_OWNER_COORDINATOR ? "" : name)}>
              <SelectTrigger aria-label="New owner coordinator" className="w-full min-w-0"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY_OWNER_COORDINATOR}>Anyone in this role</SelectItem>
                {owners.map((item) => <SelectItem key={item.id} value={item.coordinatorName}>{item.coordinatorName} · {coordinatorRoleLabel(item.role)}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
        </div>
        <label className="grid gap-1.5">
          <span className={FIELD_LABEL}>Why</span>
          <textarea aria-label="Reassignment reason" required value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className={FIELD_AREA} />
        </label>
      </div>
    </FormDialog>
  );
}

const CHOICE = "min-h-9 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed aria-pressed:bg-success-soft aria-pressed:text-success";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

/**
 * Who's here: each other coordinator on the event with Present, Late or Absent as one switch. Absent asks first,
 * because it adds a permanent reliability note.
 */
export function TeamAttendance({ roleView, operatorActions }: { roleView: PrismCoordinatorRoleView; operatorActions: CoordinatorOperatorActionsModel }) {
  const [confirming, setConfirming] = useState<PrismCoordinatorAssignment | null>(null);
  const targets = delegatedAttendanceTargets(roleView.coordinatorAssignments, roleView.assignment.id);
  // A prompt opened for a coordinator who has since been replaced or released is dropped rather than acted on.
  const confirmingTarget = confirming ? targets.find((item) => item.id === confirming.id) ?? null : null;
  const present = targets.filter((item) => item.attendanceStatus === "present" || item.attendanceStatus === "late").length;

  function mark(item: PrismCoordinatorAssignment, choice: CoordinatorAttendanceChoice) {
    if (requiresAttendanceConfirmation(choice)) setConfirming(item);
    else operatorActions.updateAttendance(item.id, choice);
  }

  return (
    <section aria-labelledby="coordinator-whos-here">
      <div className="flex items-baseline gap-2 px-4 pb-2 pt-4 sm:px-5">
        <h2 id="coordinator-whos-here" className="text-sm font-semibold text-foreground">Who&apos;s here</h2>
        {targets.length ? <span className="text-xs text-muted-foreground">{present} of {targets.length} here</span> : null}
      </div>
      {targets.length === 0 ? <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-5">No other coordinators are working this event.</p> : (
        <ul className="divide-y divide-border border-t border-border">
          {targets.map((item) => {
            const current = item.attendanceStatus ?? "pending";
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 sm:px-5">
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-muted-foreground">{initials(item.coordinatorName)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{item.coordinatorName}</p>
                  <p className="truncate text-xs text-muted-foreground">{coordinatorRoleLabel(item.role)}</p>
                </div>
                <div role="group" aria-label={`${item.coordinatorName}'s attendance`} className="inline-flex overflow-hidden rounded-md border border-border">
                  {COORDINATOR_ATTENDANCE_CHOICES.map((choice) => (
                    <button
                      key={choice.value}
                      type="button"
                      aria-pressed={current === choice.value}
                      disabled={operatorActions.busy || current === choice.value}
                      onClick={() => mark(item, choice.value)}
                      className={cn(CHOICE, "border-l border-border first:border-l-0", choice.value === "absent" && "aria-pressed:bg-danger-soft aria-pressed:text-danger")}
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        icon={UserMinus}
        tone="danger"
        open={confirmingTarget !== null}
        onOpenChange={(open) => { if (!open) setConfirming(null); }}
        title={confirmingTarget ? `Mark ${confirmingTarget.coordinatorName} absent?` : "Mark absent?"}
        description="This adds a permanent reliability note to their profile."
        actionLabel="Mark absent"
        cancelLabel="Keep as is"
        busy={operatorActions.busy}
        onAction={() => {
          if (confirmingTarget) operatorActions.updateAttendance(confirmingTarget.id, "absent");
          setConfirming(null);
        }}
      />
    </section>
  );
}

/** The operator and the ingress and egress coordinators check suppliers in and out on site. */
export function canCheckSuppliers(roleView: Pick<PrismCoordinatorRoleView, "isDesignatedOperator" | "role">): boolean {
  return Boolean(roleView.isDesignatedOperator) || isIngressOrEgressRole(roleView.role);
}
