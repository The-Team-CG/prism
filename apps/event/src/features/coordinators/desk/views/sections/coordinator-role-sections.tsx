"use client";
import { DateTimePicker } from "@prism/ui/components/date-time-picker";
import { formatPortalDateTime, formatPortalTime } from "@prism/ui/format-date";

import { AlertTriangle, CheckCircle2, CircleCheck, Radio, ShieldCheck } from "lucide-react";
import { Fragment, useId, useRef } from "react";
import { ResolveIssueControl } from "@/features/live-ops/workspace";
import { Button } from "@prism/ui/components/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@prism/ui/components/sheet";
import { PrismListRow } from "@prism/ui/action-list";
import { PrismEmptyLine, PrismSection } from "@prism/ui/page-blocks";
import { CoordinatorEmpty } from "./coordinator-blocks";
import { label } from "@/features/pmcm-kit";
import {
  coordinatorAttendanceControlCopy,
  coordinatorAttendanceRecordLine,
  coordinatorIssueFormCopy,
  coordinatorTaskFormCopy,
} from "../../model/coordinator-view-copy";
import { recordedAttendanceLabel, type CoordinatorAttendanceChoice } from "../../model/coordinators-desk-rules";
import { isOpenIssue, isOpenTask, issueTone, openIssues } from "../../model/coordinator-shift";
import type { CoordinatorRole, PrismCoordinatorRoleView } from "@prism/types";
import { canonicalCoordinatorRole, coordinatorRoleLabel } from "@prism/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { FIELD_AREA, FIELD_INPUT, FIELD_LABEL, FORM_ALERT, FORM_SUBMIT } from "./coordinator-view-primitives";
import { LoadingState } from "@prism/ui/components/loading-state";
import {
  CoordinatorRoleActions,
  CoordinatorTaskQueue,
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

export function CoordinatorTaskFormFields({ taskForm, onDone }: { taskForm: CoordinatorTaskFormModel; onDone: () => void }) {
  const copy = coordinatorTaskFormCopy(taskForm.busy, taskForm.routesAway);
  const fieldId = useId();
  async function submit() {
    if (await taskForm.submit()) onDone();
  }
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
      {taskForm.error ? <p role="alert" className={FORM_ALERT}>{taskForm.error}</p> : null}
      <button type="button" disabled={taskForm.busy || !taskForm.title.trim()} onClick={() => void submit()} className={FORM_SUBMIT}>
        {copy.submitLabel}
      </button>
    </div>
  );
}

/** The full issue form, behind "More details" in the quick report. */
export function CoordinatorIssueFormFields({ issueForm, onDone }: { issueForm: CoordinatorIssueFormModel; onDone: () => void }) {
  const copy = coordinatorIssueFormCopy(issueForm.busy);
  const fieldId = useId();
  async function submit() {
    if (await issueForm.submit()) onDone();
  }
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
      {issueForm.error ? <p role="alert" className={FORM_ALERT}>{issueForm.error}</p> : null}
      <button type="button" disabled={issueForm.busy || !issueForm.title.trim()} onClick={() => void submit()} className={FORM_SUBMIT}>
        {copy.submitLabel}
      </button>
    </div>
  );
}

type CoordinatorRoleDataProps = {
  section?: "tasks" | "issues";
  roleViewLoading: boolean;
  roleViewError: string | null;
  roleView: PrismCoordinatorRoleView | null;
  registrationRole: boolean;
  taskForm: CoordinatorTaskFormModel;
  reassignment: CoordinatorReassignmentModel;
  taskActions: CoordinatorTaskActionsModel;
  operatorActions: CoordinatorOperatorActionsModel;
};

export function CoordinatorRoleData({ section = "tasks", roleViewLoading, roleViewError, roleView, ...rest }: CoordinatorRoleDataProps) {
  if (roleViewLoading && !roleView) return <CoordinatorRoleLoading />;
  if (roleViewError) return <CoordinatorRoleError message={roleViewError} />;
  if (!roleView) return null;
  return section === "tasks" ? <CoordinatorTasksPage roleView={roleView} {...rest} /> : <CoordinatorIssuesPage roleView={roleView} registrationRole={rest.registrationRole} operatorActions={rest.operatorActions} />;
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

/** The Log a task form in a side panel, opened from Tasks or from More. It closes once the task is saved. */
export function CoordinatorTaskSheet({ taskForm, open, onOpenChange, side = "right" }: { taskForm: CoordinatorTaskFormModel; open: boolean; onOpenChange: (open: boolean) => void; side?: "right" | "bottom" }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={side} className={side === "bottom" ? "max-h-[92dvh] overflow-y-auto rounded-t-2xl" : "w-full overflow-y-auto sm:max-w-lg"}>
        <SheetHeader>
          <SheetTitle>Log a task</SheetTitle>
          <SheetDescription>Something that needs doing on the day. It goes to the queue of the role you choose.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6"><CoordinatorTaskFormFields taskForm={taskForm} onDone={() => onOpenChange(false)} /></div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Tasks: the work grouped by where it stands, then the operator's controls. Its status line and Log a task sit above;
 * a coordinator who cannot log tasks is told why instead.
 */
function CoordinatorTasksPage({ roleView, taskForm, reassignment, taskActions, operatorActions }: Omit<CoordinatorRoleDataProps, "section" | "roleViewLoading" | "roleViewError" | "roleView"> & { roleView: PrismCoordinatorRoleView }) {
  return (
    <div className="grid gap-4">
      {taskForm.blockedReason ? <p role="note" className="max-w-3xl lg:max-w-none rounded-lg bg-attention-soft px-3 py-2 text-sm text-attention">{taskForm.blockedReason}</p> : null}
      <CoordinatorTaskQueue roleView={roleView} taskActions={taskActions} />
      {roleView.isDesignatedOperator ? (
        <PrismSection bare id="coordinator-team-checks" title="Team controls" description="As the onsite operator: reassign tasks and update colleagues' attendance." className="mt-2 max-w-3xl lg:max-w-none">
          <div className="grid gap-4"><CoordinatorRoleActions roleView={roleView} reassignment={reassignment} operatorActions={operatorActions} /></div>
        </PrismSection>
      ) : null}
    </div>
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

type Issue = PrismCoordinatorRoleView["urgentIssues"][number];

function issueStatus(issue: Issue) {
  if (!isOpenIssue(issue)) return { status: issue.resolvedAt ? `Resolved ${formatPortalTime(issue.resolvedAt, "")}`.trim() : "Resolved" };
  if (!issue.slaDueAt) return { status: "No deadline" };
  if (issue.slaStatus === "overdue") return { status: "Overdue", detail: `was due ${formatPortalDateTime(issue.slaDueAt)}` };
  return { status: `Due ${formatPortalTime(issue.slaDueAt, "")}`.trim(), detail: formatPortalDateTime(issue.slaDueAt) };
}

function IssueRow({ issue }: { issue: Issue }) {
  const tone = issueTone(issue);
  const status = issueStatus(issue);
  const meta = [`${label(issue.severity)} severity`, issue.affectedArea, issue.ownerName || issue.ownerRole || "Unassigned"].filter(Boolean).join(" · ");
  return (
    <PrismListRow
      icon={tone === "done" ? CircleCheck : Radio}
      tone={tone}
      title={issue.title}
      meta={meta}
      metaTitle={meta}
      detail={isOpenIssue(issue) ? issue.description || undefined : issue.resolution || undefined}
      status={status.status}
      statusDetail={status.detail}
    />
  );
}

/** UAT 10.3: an open issue in the coordinator's own role that is not already theirs can be taken. */
function canTakeIssue(issue: Issue, roleView: PrismCoordinatorRoleView) {
  if (roleView.isDesignatedOperator || !isOpenIssue(issue) || !issue.ownerRole?.trim()) return false;
  const sameRole = (canonicalCoordinatorRole(issue.ownerRole) ?? issue.ownerRole).toLowerCase() === (canonicalCoordinatorRole(roleView.role) ?? roleView.role).toLowerCase();
  return sameRole && issue.ownerName?.trim().toLowerCase() !== roleView.assignment.coordinatorName.trim().toLowerCase();
}

function IssueList({ label, issues, operator = null, taker = null }: {
  label: string;
  issues: Issue[];
  operator?: CoordinatorOperatorActionsModel | null;
  /** A coordinator who is not the operator: may take open issues in their own role. */
  taker?: { roleView: PrismCoordinatorRoleView; actions: CoordinatorOperatorActionsModel } | null;
}) {
  return (
    <section aria-label={label} className="grid max-w-3xl lg:max-w-none gap-1.5">
      <h2 className="px-1 text-xs font-semibold text-muted-foreground">{label} · {issues.length}</h2>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {issues.map((issue) => (
          <Fragment key={issue.id}>
            <IssueRow issue={issue} />
            {operator && isOpenIssue(issue) ? (
              <li aria-label={`Actions for ${issue.title}`} className="flex flex-wrap items-start gap-2 px-4 py-3">
                <ResolveIssueControl busy={operator.busy} onResolve={(resolution) => operator.resolveIssue(issue.id, resolution)} />
                <button type="button" disabled={operator.busy} onClick={() => void operator.escalateIssue(issue.id, issue.severity, issue.title)} className="h-10 rounded-md bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60">
                  Escalate to PMCM
                </button>
              </li>
            ) : null}
            {taker && canTakeIssue(issue, taker.roleView) ? (
              <li aria-label={`Actions for ${issue.title}`} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <Button type="button" size="sm" disabled={taker.actions.busy} onClick={() => void taker.actions.takeIssue(issue.id)}>I&apos;m handling this</Button>
                <span className="text-xs text-muted-foreground">It is in your role. The event day operator resolves it.</span>
              </li>
            ) : null}
          </Fragment>
        ))}
      </ul>
    </section>
  );
}

/**
 * Issues: open issues most serious first, then resolved ones. Its status line and Report sit above. UAT 10.3: every
 * coordinator reports; only the event day operator PMCM designated resolves (with a note) or escalates.
 */
function CoordinatorIssuesPage({ roleView, registrationRole, operatorActions }: { roleView: PrismCoordinatorRoleView; registrationRole: boolean; operatorActions: CoordinatorOperatorActionsModel }) {
  const open = openIssues(roleView.urgentIssues);
  const resolved = roleView.urgentIssues.filter((issue) => !isOpenIssue(issue));
  const operator = roleView.isDesignatedOperator ? operatorActions : null;
  const taker = operator ? null : { roleView, actions: operatorActions };
  return (
    <div className="grid gap-4">
      <p className="max-w-3xl lg:max-w-none px-1 text-xs text-muted-foreground">
        {operator
          ? "You are the event day operator: resolve each issue with a note, or escalate it to PMCM."
          : "Every issue on the event is listed. You report issues and can take one in your role; the event day operator resolves or escalates them."}
      </p>
      {operatorActions.error ? <p role="alert" className="max-w-3xl lg:max-w-none px-1 text-sm text-destructive">{operatorActions.error}</p> : null}
      {open.length ? <IssueList label="Open issues" issues={open} operator={operator} taker={taker} /> : (
        <CoordinatorEmpty icon={CheckCircle2} title="No open issues">Report one whenever something goes wrong on the day. PMCM sees it straight away.</CoordinatorEmpty>
      )}
      {resolved.length ? <IssueList label="Resolved" issues={resolved} /> : null}
      <p className="max-w-3xl lg:max-w-none px-1 text-xs text-muted-foreground">{registrationRole ? "Check-ins include walk-ins flagged for PMCM review." : "Guest names are hidden for your role."}</p>
    </div>
  );
}
