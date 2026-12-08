"use client";

import { type ReactNode, useState } from "react";
import { CheckCircle2, ChevronDown, Circle, FileText, LockKeyhole, PackageCheck, Truck } from "lucide-react";
import { SUPPLIER_AWAITING_CONFORME, type PrismSupplierWorkflowWorkspace } from "@prism/types";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { OverlayIcon } from "@prism/ui/overlay";
import { Button } from "@prism/ui/components/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@prism/ui/components/collapsible";
import { Input } from "@prism/ui/components/input";
import { StatusBadge } from "@prism/ui/components/status-badge";
import { EVENT_STATUS_ACTIONS, buildBookingSteps, canReportSupplierEventDayStatus, isEventStatusStepAllowed, statusLabel, type SupplierWithdrawalForm } from "../../model/supplier-workspace-rules";
import type { PrismSupplierQuoteRequest } from "../../model/supplier-workspace-types";
import { RequirementMark } from "@prism/ui/components/field";

type PanelState = "current" | "done" | "locked";
type Contract = PrismSupplierWorkflowWorkspace["contracts"][number];
type Schedule = PrismSupplierWorkflowWorkspace["schedules"][number];
type CreativeTask = PrismSupplierWorkflowWorkspace["creativeTasks"][number];

export type BookingHandlers = {
  onReadinessNoteChange: (id: string, v: string) => void;
  onStatusNoteChange: (id: string, v: string) => void;
  onConfirmAssignment: (req: PrismSupplierQuoteRequest) => void;
  onWithdraw: (req: PrismSupplierQuoteRequest, form: SupplierWithdrawalForm) => void;
  onConfirmReadiness: (req: PrismSupplierQuoteRequest) => void;
  onSaveContract: (req: PrismSupplierQuoteRequest, file: File, contractTotal: number) => void;
  onUpdateStatus: (req: PrismSupplierQuoteRequest, status: string, photo?: File) => void;
  onAcknowledgeSchedule: (requestId: string, revision: number) => void;
  onRequestScheduleChange: (requestId: string, revision: number, reason: string) => void;
  onUpdateProgress: (taskId: string, note: string) => void;
  onSubmitCreativeTask: (requestId: string, taskId: string, note: string, file?: File) => void;
  onDownloadObject: (objectId: string) => void;
};

const ACTIVE_TASK_STATUSES = ["open", "in_progress", "changes_requested"];
const CONTRACT_ACTION_STATUSES = ["missing", "changes_requested", undefined];
const ASSIGNMENT_FIRST = "Confirm the assignment first.";

function BookingStepPanel({ title, state, summary, children }: { title: string; state: PanelState; summary?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(state === "current");
  const tile = (
    <OverlayIcon
      icon={state === "done" ? CheckCircle2 : state === "locked" ? LockKeyhole : Circle}
      tone={state === "done" ? "success" : state === "locked" ? "neutral" : "primary"}
      className="size-9 rounded-lg [&>svg]:size-4"
    />
  );
  const text = (
    <span className="min-w-0 flex-1">
      <span className={`block text-sm font-semibold ${state === "locked" ? "text-muted-foreground" : "text-foreground"}`}>{title}</span>
      {summary ? <span className="mt-0.5 block text-xs text-muted-foreground">{summary}</span> : null}
    </span>
  );
  if (state === "locked" || !children) return <li className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">{tile}{text}</li>;
  return (
    <li className="border-b border-border last:border-b-0">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex w-full items-center gap-3 py-3 text-left">
          {tile}{text}
          <ChevronDown aria-hidden className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </CollapsibleTrigger>
        <CollapsibleContent className="pb-4 pl-12">{children}</CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function AssignmentStep({ req, busy, onConfirmAssignment }: { req: PrismSupplierQuoteRequest; busy: string | null; onConfirmAssignment: BookingHandlers["onConfirmAssignment"] }) {
  const confirmed = req.assignmentStatus === "confirmed";
  const awaitingClient = req.assignmentStatus === SUPPLIER_AWAITING_CONFORME;
  const summary = confirmed
    ? `Confirmed ${buildBookingSteps(req)[0].meta}`
    : awaitingClient ? "PMCM priced the proposal with your quote. You confirm once the client signs the conforme." : "Acknowledge that you accept this assignment from PMCM.";
  return (
    <BookingStepPanel title="Confirm assignment" state={confirmed ? "done" : awaitingClient ? "locked" : "current"} summary={summary}>
      {confirmed || awaitingClient ? null : (
        <Button type="button" size="sm" disabled={busy === `${req.id}:assignment`} onClick={() => onConfirmAssignment(req)} className="rounded-md font-semibold">
          <CheckCircle2 className="size-4" /> Confirm assignment
        </Button>
      )}
    </BookingStepPanel>
  );
}

function ContractStep({ req, contracts, busy, onSaveContract, onDownloadObject }: { req: PrismSupplierQuoteRequest; contracts: Contract[]; busy: string | null } & Pick<BookingHandlers, "onSaveContract" | "onDownloadObject">) {
  const [file, setFile] = useState<File | null>(null);
  const [total, setTotal] = useState("");
  const contractTotal = Number(total);
  const totalValid = Number.isInteger(contractTotal) && contractTotal > 0;
  const assignmentConfirmed = req.assignmentStatus === "confirmed";
  const state: PanelState = !assignmentConfirmed ? "locked" : CONTRACT_ACTION_STATUSES.includes(req.contractReviewStatus) ? "current" : "done";
  return (
    <BookingStepPanel title="Signed contract" state={state} summary={assignmentConfirmed ? buildBookingSteps(req)[2].meta : ASSIGNMENT_FIRST}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          <span>Signed contract file<RequirementMark requirement="required" /></span>
          <Input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="h-11 rounded-md py-2" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          <span>Contract total (PHP)<RequirementMark requirement="required" /></span>
          <Input type="number" min={1} step={1} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} className="h-11 rounded-md" />
        </label>
        <Button type="button" size="sm" variant="outline" disabled={!file || !totalValid || busy === `${req.id}:contract`} onClick={() => { if (file && totalValid) onSaveContract(req, file, contractTotal); }} className="h-11 rounded-md font-semibold">
          <FileText className="size-4" /> Upload contract
        </Button>
      </div>
      {contracts.map((contract) => (
        <div key={contract.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs">
          <span className="truncate font-semibold">v{contract.version} · {contract.fileName}</span>
          <span>{statusLabel(contract.reviewStatus)}{contract.reviewReason ? ` · ${contract.reviewReason}` : ""}{contract.quoteMismatch ? " · Total differs from your selected quote" : ""}</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => onDownloadObject(contract.storedObjectId)}>Download</Button>
        </div>
      ))}
    </BookingStepPanel>
  );
}

function ScheduleStep({ requestId, schedule, onAcknowledgeSchedule, onRequestScheduleChange }: { requestId: string; schedule: Schedule } & Pick<BookingHandlers, "onAcknowledgeSchedule" | "onRequestScheduleChange">) {
  const [reason, setReason] = useState("");
  const acknowledged = schedule.acknowledgedRevision === schedule.revision;
  return (
    <BookingStepPanel title={`Schedule · revision ${schedule.revision}`} state={acknowledged ? "done" : "current"} summary={acknowledged ? "You acknowledged this revision." : "Acknowledge these times or ask PMCM to change them."}>
      <p className="text-xs text-muted-foreground">Arrive {formatPortalDateTime(schedule.ingressAt)} · Leave {formatPortalDateTime(schedule.egressAt)} · {schedule.location}</p>
      {schedule.notes ? <p className="mt-1 text-xs text-muted-foreground">{schedule.notes}</p> : null}
      {acknowledged ? null : (
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for requested change" className="h-9 rounded-md" />
          <Button type="button" size="sm" onClick={() => onAcknowledgeSchedule(requestId, schedule.revision)} className="rounded-md">Acknowledge</Button>
          <Button type="button" size="sm" variant="outline" disabled={!reason.trim()} onClick={() => onRequestScheduleChange(requestId, schedule.revision, reason.trim())} className="rounded-md">Request change</Button>
        </div>
      )}
      {schedule.changeRequestNote ? <p className="mt-2 text-xs text-attention dark:text-amber-300">Change requested: {schedule.changeRequestNote}</p> : null}
    </BookingStepPanel>
  );
}

function CreativeTaskStep({ requestId, task, busy, onUpdateProgress, onSubmitCreativeTask, onDownloadObject }: { requestId: string; task: CreativeTask; busy: string | null } & Pick<BookingHandlers, "onUpdateProgress" | "onSubmitCreativeTask" | "onDownloadObject">) {
  const [draft, setDraft] = useState<string>();
  const [file, setFile] = useState<File | null>(null);
  const note = draft ?? task.supplierProgressNote;
  const active = ACTIVE_TASK_STATUSES.includes(task.status);
  const working = busy === `creative:${task.id}`;
  return (
    <BookingStepPanel title={task.title} state={active ? "current" : "done"} summary={task.dueAt ? `Due ${formatPortalDateTime(task.dueAt)}` : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2"><p className="min-w-0 whitespace-pre-wrap text-xs text-muted-foreground">{task.brief}</p><StatusBadge status={task.status} /></div>
      {active ? <>
        <Input className="mt-3 h-9 rounded-md" value={note} disabled={working} onChange={(e) => setDraft(e.target.value)} placeholder="Progress note for PMCM" />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={working} onClick={() => onUpdateProgress(task.id, note)} className="rounded-md">Save progress</Button>
          <Input type="file" disabled={working} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="h-9 max-w-xs rounded-md pt-1.5" />
          <Button type="button" size="sm" disabled={working || (!note.trim() && !file)} onClick={() => onSubmitCreativeTask(requestId, task.id, note, file ?? undefined)} className="rounded-md">Submit deliverable</Button>
        </div>
      </> : null}
      {task.reviewNote ? <p className="mt-2 text-xs text-muted-foreground">PMCM review: {task.reviewNote}</p> : null}
      {task.submissions.map((submission) => <div key={submission.id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span>Submission v{submission.version} · {submission.note}</span>{submission.storedObjectId ? <Button type="button" size="sm" variant="ghost" onClick={() => onDownloadObject(submission.storedObjectId!)}>Download</Button> : null}</div>)}
    </BookingStepPanel>
  );
}

function readinessStepView(req: PrismSupplierQuoteRequest): { state: PanelState; summary: string } {
  if (req.assignmentStatus !== "confirmed") return { state: "locked", summary: ASSIGNMENT_FIRST };
  if (req.readinessStatus === "confirmed") return { state: "done", summary: `Confirmed ${buildBookingSteps(req)[1].meta}` };
  return { state: "current", summary: "Tell PMCM when your preparation is complete." };
}

function ReadinessStep({ req, note, busy, onReadinessNoteChange, onConfirmReadiness }: { req: PrismSupplierQuoteRequest; note?: string; busy: string | null } & Pick<BookingHandlers, "onReadinessNoteChange" | "onConfirmReadiness">) {
  const { state, summary } = readinessStepView(req);
  return (
    <BookingStepPanel title="Confirm readiness" state={state} summary={summary}>
      {state === "done" ? null : (
        <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            <span>Readiness notes<RequirementMark requirement="optional" /></span>
            <Input value={note ?? req.readinessNotes ?? ""} onChange={(e) => onReadinessNoteChange(req.id, e.target.value)} className="h-11 rounded-md" placeholder="Setup constraints or no concerns" />
          </label>
          <div>
            <Button type="button" size="sm" disabled={busy === `${req.id}:readiness`} onClick={() => onConfirmReadiness(req)} className="rounded-md font-semibold">
              <PackageCheck className="size-4" /> Confirm readiness
            </Button>
          </div>
        </div>
      )}
    </BookingStepPanel>
  );
}

function EventDayStep({ req, note, busy, onStatusNoteChange, onUpdateStatus }: { req: PrismSupplierQuoteRequest; note?: string; busy: string | null } & Pick<BookingHandlers, "onStatusNoteChange" | "onUpdateStatus">) {
  const canReport = canReportSupplierEventDayStatus(req);
  const [photo, setPhoto] = useState<File | null>(null);
  return (
    <>
      {req.eventDayStatus === "late" ? (
        <li role="status" className="my-2 rounded-md bg-attention/10 px-3 py-2 text-sm font-semibold text-attention dark:text-amber-200">
          Late arrival: your planned arrival time has passed.{canReport ? " Report your status below." : " Confirm your assignment and readiness to report your status."}
        </li>
      ) : null}
      <BookingStepPanel title="Onsite status" state={canReport ? "current" : "locked"} summary={canReport ? "Report each stage as it happens onsite." : "Confirm your assignment and readiness first."}>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          <span>Status note<RequirementMark requirement="optional" /></span>
          <Input value={note ?? req.eventDayNotes ?? ""} onChange={(e) => onStatusNoteChange(req.id, e.target.value)} className="h-11 rounded-md" placeholder="Anything PMCM should know" />
        </label>
        <label className="mt-3 grid gap-1.5 text-sm font-medium text-foreground">
          <span>Photo for this update<RequirementMark requirement="optional" /></span>
          <Input type="file" accept="image/jpeg,image/png" disabled={!canReport || busy !== null} onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="h-11 rounded-md pt-2.5" />
        </label>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {EVENT_STATUS_ACTIONS.map(({ status, label, helper }) => (
            <button key={status} type="button" disabled={!isEventStatusStepAllowed(req.eventDayStatus, status) || busy === `${req.id}:${status}`} onClick={() => { onUpdateStatus(req, status, photo ?? undefined); setPhoto(null); }}
              className={`flex h-20 w-full flex-col items-center justify-center gap-1 rounded-lg border font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${req.eventDayStatus === status ? "border-primary bg-primary text-white disabled:opacity-100" : "border-border bg-card text-foreground enabled:hover:border-primary/40 enabled:hover:bg-muted/40"}`}>
              <Truck className="size-5" aria-hidden="true" />
              <span className="text-sm">{label}</span>
              <span className="text-2xs font-semibold opacity-70">{helper}</span>
            </button>
          ))}
        </div>
      </BookingStepPanel>
    </>
  );
}

export function BookingSteps({ req, workflowWorkspace, readinessNote, statusNote, busy, handlers }: {
  req: PrismSupplierQuoteRequest;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  readinessNote?: string;
  statusNote?: string;
  busy: string | null;
  handlers: BookingHandlers;
}) {
  const forRequest = <Item extends { requestId: string }>(items: Item[] = []) => items.filter((item) => item.requestId === req.id);
  return (
    <ul>
      <AssignmentStep req={req} busy={busy} onConfirmAssignment={handlers.onConfirmAssignment} />
      <ContractStep req={req} contracts={forRequest(workflowWorkspace?.contracts)} busy={busy} onSaveContract={handlers.onSaveContract} onDownloadObject={handlers.onDownloadObject} />
      {forRequest(workflowWorkspace?.schedules).map((schedule) => (
        <ScheduleStep key={schedule.id} requestId={req.id} schedule={schedule} onAcknowledgeSchedule={handlers.onAcknowledgeSchedule} onRequestScheduleChange={handlers.onRequestScheduleChange} />
      ))}
      {forRequest(workflowWorkspace?.creativeTasks).map((task) => (
        <CreativeTaskStep key={task.id} requestId={req.id} task={task} busy={busy} onUpdateProgress={handlers.onUpdateProgress} onSubmitCreativeTask={handlers.onSubmitCreativeTask} onDownloadObject={handlers.onDownloadObject} />
      ))}
      <ReadinessStep req={req} note={readinessNote} busy={busy} onReadinessNoteChange={handlers.onReadinessNoteChange} onConfirmReadiness={handlers.onConfirmReadiness} />
      <EventDayStep req={req} note={statusNote} busy={busy} onStatusNoteChange={handlers.onStatusNoteChange} onUpdateStatus={handlers.onUpdateStatus} />
    </ul>
  );
}
