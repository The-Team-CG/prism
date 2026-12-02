"use client";
import { DateTimePicker } from "@prism/ui/components/date-time-picker";

import { AlertTriangle, ListPlus, ShieldCheck } from "lucide-react";
import { useId, useRef } from "react";
import { Button } from "@prism/ui/components/button";
import { FormDialog } from "@prism/ui/overlay";
import { PrismEmptyLine, PrismSection } from "@prism/ui/page-blocks";
import {
  coordinatorAttendanceControlCopy,
  coordinatorAttendanceRecordLine,
  coordinatorTaskFormCopy,
} from "../../model/coordinator-view-copy";
import { recordedAttendanceLabel, type CoordinatorAttendanceChoice } from "../../model/coordinators-desk-rules";
import type { CoordinatorRole, PrismCoordinatorRoleView } from "@prism/types";
import { canonicalCoordinatorRole, coordinatorRoleLabel } from "@prism/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { FIELD_AREA, FIELD_INPUT, FIELD_LABEL, FORM_ALERT, FORM_SUBMIT } from "./coordinator-view-primitives";
import { LoadingState } from "@prism/ui/components/loading-state";
import { CoordinatorWorkPage } from "./coordinator-work-page";
import {
  type CoordinatorOperatorActionsModel,
  type CoordinatorReassignmentModel,
  type CoordinatorTaskActionsModel,
} from "./coordinator-operator-sections";

export type CoordinatorAttendanceFormModel = {
  status: string;
  choices: readonly { value: CoordinatorAttendanceChoice; label: string }[];
  canMark: boolean;
  windowOpen: boolean;
  markedAt: string | null;
  hasAssignment: boolean;
  replaced: boolean;
  isDisabled: (choice: CoordinatorAttendanceChoice) => boolean;
  pendingChoice: CoordinatorAttendanceChoice | null;
  pendingChoiceLabel: string | null;
  busy: boolean;
  error: string | null;
  mark: (choice: CoordinatorAttendanceChoice) => void;
  confirm: () => void;
  cancel: () => void;
};

const ATTENDANCE_CHOICE_BUTTON =
  "h-11 rounded-md border border-border bg-background text-sm font-semibold transition hover:border-primary/40 hover:bg-secondary/40 disabled:cursor-not-allowed disabled:opacity-55 data-[active=true]:border-primary data-[active=true]:bg-primary-soft data-[active=true]:text-primary";

/** The coordinator marks their own attendance: three choices while the window is open, the record once it closes. */
export function CoordinatorAttendanceControl({ attendanceForm }: { attendanceForm: CoordinatorAttendanceFormModel }) {
  const choiceGroupRef = useRef<HTMLDivElement>(null);
  const recordedLabel = recordedAttendanceLabel(attendanceForm.status);
  const copy = coordinatorAttendanceControlCopy({
    hasAssignment: attendanceForm.hasAssignment,
    replaced: attendanceForm.replaced,
    windowOpen: attendanceForm.windowOpen,
    recordedLabel,
    pendingChoiceLabel: attendanceForm.pendingChoiceLabel,
  });

  return (
    <div id="coordinator-attendance" className="scroll-mt-24">
      {copy.blockedReason || copy.closedReason ? (
        <p role="status" className="text-sm text-muted-foreground">{copy.blockedReason ?? copy.closedReason}</p>
      ) : (
        <>
          <div ref={choiceGroupRef} role="group" aria-label="Your attendance" className="grid gap-2 sm:grid-cols-3">
            {attendanceForm.choices.map((choice) => (
              <button
                key={choice.value}
                type="button"
                disabled={attendanceForm.busy || attendanceForm.isDisabled(choice.value)}
                aria-pressed={attendanceForm.status === choice.value}
                data-active={attendanceForm.status === choice.value}
                onClick={() => attendanceForm.mark(choice.value)}
                className={ATTENDANCE_CHOICE_BUTTON}
              >
                {choice.label}
              </button>
            ))}
          </div>
          {recordedLabel ? (
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              <span>{coordinatorAttendanceRecordLine(recordedLabel, attendanceForm.markedAt)}</span>
              {" · "}
              <button
                type="button"
                disabled={attendanceForm.busy}
                onClick={() => choiceGroupRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus()}
                className="font-semibold text-primary focus-visible:ring-2 focus-visible:ring-primary"
              >
                Change
              </button>
            </p>
          ) : null}
        </>
      )}
      {copy.confirmPrompt ? (
        <div className="mt-3 rounded-md border border-danger/25 bg-danger/8 px-3 py-3">
          <p className="text-xs font-semibold text-danger">{copy.confirmPrompt}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={attendanceForm.busy} onClick={attendanceForm.confirm} className={FORM_SUBMIT}>
              {copy.confirmLabel}
            </button>
            <button type="button" onClick={attendanceForm.cancel} className="h-11 rounded-md border border-border px-3 text-sm font-semibold">
              {copy.cancelLabel}
            </button>
          </div>
        </div>
      ) : null}
      {attendanceForm.error ? <p role="alert" className={`mt-3 ${FORM_ALERT}`}>{attendanceForm.error}</p> : null}
    </div>
  );
}

export type CoordinatorTaskFormModel = {
  title: string;
  setTitle: (value: string) => void;
  role: CoordinatorRole;
  setRole: (value: string) => void;
  priority: string;
  setPriority: (value: string) => void;
  notes: string;
  setNotes: (value: string) => void;
  dueAt: string;
  setDueAt: (value: string) => void;
  assignToMe: boolean;
  setAssignToMe: (value: boolean) => void;
  roleOptions: CoordinatorRole[];
  /** Set when this coordinator cannot log tasks at all, saying why; null otherwise. */
  blockedReason: string | null;
  routesAway: boolean;
  busy: boolean;
  error: string | null;
  /** Resolves true once the task is logged. */
  submit: () => Promise<boolean>;
};

export type CoordinatorIssueFormModel = {
  title: string;
  setTitle: (value: string) => void;
  severity: string;
  setSeverity: (value: string) => void;
  affectedArea: string;
  setAffectedArea: (value: string) => void;
  description: string;
  setDescription: (value: string) => void;
  slaDueAt: string;
  setSlaDueAt: (value: string) => void;
  assignToMe: boolean;
  setAssignToMe: (value: boolean) => void;
  busy: boolean;
  error: string | null;
  /** Resolves true once the issue is reported. The quick report passes its own fields instead of the form's. */
  submit: (quick?: { title: string; severity: string; affectedArea: string; description: string }) => Promise<boolean>;
};

/** The Log a task fields; the Form around them sends it. */
export function CoordinatorTaskFormFields({ taskForm }: { taskForm: CoordinatorTaskFormModel }) {
  const copy = coordinatorTaskFormCopy(taskForm.busy, taskForm.routesAway);
  const fieldId = useId();
  return (
    <div className="space-y-3">
      <label className="grid gap-1.5">
        <span className={FIELD_LABEL}>Task title (required)</span>
        <input value={taskForm.title} onChange={(e) => taskForm.setTitle(e.target.value)} required placeholder="Stage cue check, ingress sweep" className={FIELD_INPUT} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor={`${fieldId}-role`} className={FIELD_LABEL}>Assigned role (required)</label>
          <Select value={taskForm.role} onValueChange={taskForm.setRole} required>
            <SelectTrigger id={`${fieldId}-role`} className="w-full min-w-0"><SelectValue /></SelectTrigger>
            <SelectContent>
              {taskForm.roleOptions.map((role) => <SelectItem key={role} value={role}>{coordinatorRoleLabel(role)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${fieldId}-priority`} className={FIELD_LABEL}>Priority</label>
          <Select value={taskForm.priority} onValueChange={taskForm.setPriority}>
            <SelectTrigger id={`${fieldId}-priority`} className="w-full min-w-0"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="normal">Normal</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <label className="grid gap-1.5">
        <span className={FIELD_LABEL}>Notes</span>
        <textarea value={taskForm.notes} onChange={(e) => taskForm.setNotes(e.target.value)} rows={3} className={FIELD_AREA} />
      </label>
      <label className="grid gap-1.5">
        <span className={FIELD_LABEL}>Due time</span>
        <DateTimePicker value={taskForm.dueAt} onValueChange={(next) => taskForm.setDueAt(next)} />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={taskForm.assignToMe} onChange={(e) => taskForm.setAssignToMe(e.target.checked)} className="size-4" />
        <span className={FIELD_LABEL}>Assign to me</span>
      </label>
      {copy.routesAwayNotice ? <p className="rounded-md bg-attention/10 px-3 py-2 text-xs text-attention">{copy.routesAwayNotice}</p> : null}
    </div>
  );
}

/** The full issue fields, behind "More details" in the quick report; the report's Form sends them. */
export function CoordinatorIssueFormFields({ issueForm }: { issueForm: CoordinatorIssueFormModel }) {
  const fieldId = useId();
  return (
    <div className="space-y-3">
      <label className="grid gap-1.5">
        <span className={FIELD_LABEL}>Issue title (required)</span>
        <input value={issueForm.title} onChange={(e) => issueForm.setTitle(e.target.value)} required placeholder="Supplier late, walk-in queue overflow" className={FIELD_INPUT} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor={`${fieldId}-severity`} className={FIELD_LABEL}>Severity</label>
          <Select value={issueForm.severity} onValueChange={issueForm.setSeverity}>
            <SelectTrigger id={`${fieldId}-severity`} className="w-full min-w-0"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <label className="grid gap-1.5">
          <span className={FIELD_LABEL}>Affected area</span>
          <input value={issueForm.affectedArea} onChange={(e) => issueForm.setAffectedArea(e.target.value)} placeholder="e.g. Main Hall, Registration Desk" className={FIELD_INPUT} />
        </label>
      </div>
      <label className="grid gap-1.5">
        <span className={FIELD_LABEL}>What happened</span>
        <textarea value={issueForm.description} onChange={(e) => issueForm.setDescription(e.target.value)} rows={3} className={FIELD_AREA} />
      </label>
      <label className="grid gap-1.5">
        <span className={FIELD_LABEL}>Needs fixing by</span>
        <DateTimePicker value={issueForm.slaDueAt} onValueChange={(next) => issueForm.setSlaDueAt(next)} />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={issueForm.assignToMe} onChange={(e) => issueForm.setAssignToMe(e.target.checked)} className="size-4" />
        <span className={FIELD_LABEL}>I&apos;ll handle it</span>
      </label>
    </div>
  );
}

type CoordinatorRoleDataProps = {
  roleViewLoading: boolean;
  roleViewError: string | null;
  roleView: PrismCoordinatorRoleView | null;
  taskForm: CoordinatorTaskFormModel;
  reassignment: CoordinatorReassignmentModel;
  taskActions: CoordinatorTaskActionsModel;
  operatorActions: CoordinatorOperatorActionsModel;
};

/** Tasks & issues once the event's data is in, or why it is not. */
export function CoordinatorRoleData({ roleViewLoading, roleViewError, roleView, taskForm, ...rest }: CoordinatorRoleDataProps) {
  if (roleViewLoading && !roleView) return <CoordinatorRoleLoading />;
  if (roleViewError) return <CoordinatorRoleError message={roleViewError} />;
  if (!roleView) return null;
  return <CoordinatorWorkPage roleView={roleView} taskBlockedReason={taskForm.blockedReason} {...rest} />;
}

export function CoordinatorRoleLoading() {
  return (
    <PrismEmptyLine icon={ShieldCheck} className="rounded-xl border border-border bg-card px-5 py-4">
      <LoadingState label="Loading your tasks, issues and check-ins" />
    </PrismEmptyLine>
  );
}

export function CoordinatorRoleError({ message }: { message: string }) {
  return (
    <PrismEmptyLine icon={AlertTriangle} className="rounded-xl border border-border bg-card px-5 py-4">
      <p className="font-semibold text-foreground">Your event data could not be loaded</p>
      <p>{message}. Refresh the page, or ask PMCM to confirm this assignment.</p>
    </PrismEmptyLine>
  );
}

/** Log a task, as a Form, opened from Tasks or from More. It closes once the task is saved. */
export function CoordinatorTaskSheet({ taskForm, open, onOpenChange }: { taskForm: CoordinatorTaskFormModel; open: boolean; onOpenChange: (open: boolean) => void }) {
  const copy = coordinatorTaskFormCopy(taskForm.busy, taskForm.routesAway);
  return (
    <FormDialog icon={ListPlus}
      open={open}
      onOpenChange={onOpenChange}
      title="Log a task"
      description="It goes to the queue of the role you choose."
      submitLabel={copy.submitLabel}
      success={{ title: "Task logged", description: "It's in that role's queue now." }}
      busy={taskForm.busy}
      canSubmit={Boolean(taskForm.title.trim())}
      error={taskForm.error}
      dirty={Boolean(taskForm.title.trim() || taskForm.notes.trim())}
      onSubmit={(event) => { event.preventDefault(); void taskForm.submit().then((saved) => { if (saved) onOpenChange(false); }); }}
    >
      <CoordinatorTaskFormFields taskForm={taskForm} />
    </FormDialog>
  );
}

/** Venue, guests, services and notes. The budget stays with PMCM: coordinators do not see cost data. */
export function CoordinatorBriefing({ roleView }: { roleView: PrismCoordinatorRoleView }) {
  const briefing = roleView.briefing;
  if (!briefing) return <p className="text-sm text-muted-foreground">PMCM has not shared the event briefing yet.</p>;
  const facts = [
    { label: "Venue", value: briefing.venue || "Not confirmed yet" },
    { label: "Guests", value: briefing.guestCount ? `${briefing.guestCount} expected` : "Not confirmed yet" },
    { label: "Services", value: briefing.serviceRequirements.length ? briefing.serviceRequirements.join(", ") : "None listed" },
  ];
  return (
    <div className="space-y-3 text-sm">
      <dl className="grid gap-2">
        {facts.map((fact) => (
          <div key={fact.label} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="font-medium text-foreground">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {briefing.notes ? <p className="whitespace-pre-wrap leading-6 text-muted-foreground">{briefing.notes}</p> : null}
    </div>
  );
}
