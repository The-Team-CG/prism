"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { BadgeCheck, CheckCircle2, Circle, Clock3, FileText, LockKeyhole, PackageCheck, Truck, Wallet } from "lucide-react";
import type { PrismAuthenticatedSession, PrismSupplierReadinessItem, PrismSupplierWorkflowWorkspace } from "@prism/types";
import { formatPortalDate, formatPortalDateTime, manilaDateKey } from "@prism/ui/format-date";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@prism/ui/components/sheet";
import { CountdownPill, EventCard, EventCardFooter, EventCardGrid, EventCardHeader, EventCover, MoneyBar, StepProgress, eventCountdown } from "@prism/ui/event-cards";
import { PrismHero } from "@prism/ui/page-blocks";
import { formatPeso } from "@prism/ui/payment-track";
import { useEventCoverUrl } from "../../view-models/use-event-cover-url";
import { supplierWorkTargetHash, useSupplierWorkTarget } from "../../view-models/use-supplier-work-target";
import { bookingCardFacts, orderBookingCards, type BookingCardFacts } from "../../model/booking-cards";
import { Button } from "@prism/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import { Input } from "@prism/ui/components/input";
import { StatusBadge } from "@prism/ui/components/status-badge";
import { EVENT_STATUS_ACTIONS, buildBookingSteps, canReportSupplierEventDayStatus, canWithdrawFromBooking, isEventStatusStepAllowed, statusLabel, supplierWithdrawalInput, type SupplierWithdrawalForm } from "../../model/supplier-workspace-rules";

import type { PrismSupplierQuoteRequest, PrismSupplierReadinessBoard } from "../../model/supplier-workspace-types";
import { Card, CardBody, Disclosure } from "./shell-ui";

type PanelState = "current" | "done" | "locked";
type Contract = PrismSupplierWorkflowWorkspace["contracts"][number];
type Schedule = PrismSupplierWorkflowWorkspace["schedules"][number];
type CreativeTask = PrismSupplierWorkflowWorkspace["creativeTasks"][number];

type BookingHandlers = {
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

/** One booking step: the current step stays open, finished steps fold away, locked steps say why. */
function BookingStepPanel({ title, state, summary, children }: { title: string; state: PanelState; summary?: string; children?: ReactNode }) {
  const heading = (
    <span className="flex min-w-0 flex-1 items-start gap-2.5">
      {state === "done" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
        : state === "locked" ? <LockKeyhole className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          : <Circle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />}
      <span className="min-w-0">
        <span className={`block text-sm font-semibold ${state === "locked" ? "text-muted-foreground" : "text-foreground"}`}>{title}</span>
        {summary ? <span className="mt-0.5 block text-xs text-muted-foreground">{summary}</span> : null}
      </span>
    </span>
  );
  if (state === "locked" || !children) return <div className="rounded-lg border border-border px-4 py-3">{heading}</div>;
  return (
    <Disclosure defaultOpen={state === "current"} className="rounded-lg border border-border" trigger={heading}>
      {children}
    </Disclosure>
  );
}

function AssignmentStep({ req, busy, onConfirmAssignment }: { req: PrismSupplierQuoteRequest; busy: string | null; onConfirmAssignment: BookingHandlers["onConfirmAssignment"] }) {
  const confirmed = req.assignmentStatus === "confirmed";
  return (
    <BookingStepPanel title="Confirm assignment" state={confirmed ? "done" : "current"} summary={confirmed ? `Confirmed ${buildBookingSteps(req)[0].meta}` : "Acknowledge that you accept this assignment from PMCM."}>
      {confirmed ? null : (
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
          Signed contract file
          <Input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="h-11 rounded-md py-2" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Contract total (PHP)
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
            Readiness notes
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
        <p role="status" className="rounded-md border border-attention/30 bg-attention/10 px-3 py-2 text-sm font-semibold text-attention dark:text-amber-200">
          Late arrival: your planned arrival time has passed.{canReport ? " Report your status below." : " Confirm your assignment and readiness to report your status."}
        </p>
      ) : null}
      <BookingStepPanel title="Onsite status" state={canReport ? "current" : "locked"} summary={canReport ? "Report each stage as it happens onsite." : "Confirm your assignment and readiness first."}>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Status note
          <Input value={note ?? req.eventDayNotes ?? ""} onChange={(e) => onStatusNoteChange(req.id, e.target.value)} className="h-11 rounded-md" placeholder="Optional note for PMCM" />
        </label>
        <label className="mt-3 grid gap-1.5 text-sm font-medium text-foreground">
          Photo for this update (optional)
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

const EMPTY_WITHDRAWAL: SupplierWithdrawalForm = { reason: "", referralName: "", referralContact: "", sameRate: true };

/**
 * UAT 8.9: the supplier withdraws from their own booking. A reason is required; PMCM is alerted at once, and the
 * supplier can refer an equivalent replacement at the same rate.
 */
function WithdrawFromBooking({ req, busy, onWithdraw }: { req: PrismSupplierQuoteRequest; busy: string | null; onWithdraw: BookingHandlers["onWithdraw"] }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<SupplierWithdrawalForm>(EMPTY_WITHDRAWAL);
  const [error, setError] = useState<string | null>(null);
  const sending = busy === `${req.id}:withdraw`;
  if (!open) {
    return (
      <div className="flex justify-end pt-1">
        <Button type="button" variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={() => setOpen(true)}>
          Withdraw from this event
        </Button>
      </div>
    );
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = supplierWithdrawalInput(form);
    if ("error" in result) {
      setError(result.error ?? null);
      return;
    }
    setError(null);
    onWithdraw(req, form);
  };
  return (
    <form onSubmit={submit} aria-label="Withdraw from this event" className="grid gap-3 rounded-lg border border-danger/30 bg-danger/5 p-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Withdraw from this event</h3>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">PMCM is alerted right away. If you can, refer a supplier who can serve the event at the same rate.</p>
      </div>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Reason for withdrawing
        <textarea required value={form.reason} onChange={(e) => setForm((c) => ({ ...c, reason: e.target.value }))} rows={3} maxLength={500} className="rounded-md border border-border bg-card px-3 py-2 text-sm" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Replacement supplier (optional)
          <Input value={form.referralName} onChange={(e) => setForm((c) => ({ ...c, referralName: e.target.value }))} maxLength={160} className="h-10 rounded-md" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Their contact number or email
          <Input value={form.referralContact} onChange={(e) => setForm((c) => ({ ...c, referralContact: e.target.value }))} maxLength={200} className="h-10 rounded-md" />
        </label>
      </div>
      {form.referralName.trim() ? (
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={form.sameRate} onChange={(e) => setForm((c) => ({ ...c, sameRate: e.target.checked }))} className="size-4" />
          They will serve at the rate I agreed with PMCM
        </label>
      ) : null}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={sending} onClick={() => { setOpen(false); setForm(EMPTY_WITHDRAWAL); setError(null); }}>
          Keep booking
        </Button>
        <Button type="submit" variant="destructive" size="sm" disabled={sending}>
          {sending ? "Sending…" : "Withdraw and alert PMCM"}
        </Button>
      </div>
    </form>
  );
}

function BookingDetail({ req, workflowWorkspace, readinessNote, statusNote, busy, handlers }: {
  req: PrismSupplierQuoteRequest;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  readinessNote?: string;
  statusNote?: string;
  busy: string | null;
  handlers: BookingHandlers;
}) {
  const forRequest = <Item extends { requestId: string }>(items: Item[] = []) => items.filter((item) => item.requestId === req.id);
  return (
    <div className="border-t border-border">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6">
        {req.message ? <p className="min-w-0 max-w-3xl text-sm leading-6 text-foreground">{req.message}</p> : null}
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
          <BadgeCheck className="size-3.5" aria-hidden /> Selected by PMCM
        </span>
      </div>
      <div className="space-y-3 px-4 py-4 sm:px-6">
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
        {canWithdrawFromBooking(req) ? <WithdrawFromBooking req={req} busy={busy} onWithdraw={handlers.onWithdraw} /> : null}
      </div>
    </div>
  );
}

/** "7 / days to go", "Today / Event day"; nothing once the event has passed. */
function daysToGoFigure(eventDate: string | null, todayKey: string) {
  const countdown = eventDate ? eventCountdown(eventDate, todayKey) : null;
  if (!countdown || countdown.days < 0) return undefined;
  if (countdown.days === 0) return { value: "Today", label: "Event day" };
  return { value: String(countdown.days), label: countdown.days === 1 ? "day to go" : "days to go" };
}

/**
 * An opened booking's lead, the same dark card over the event's cover that clients and PMCM see on an event's
 * overview: the event, the service and date, how far away it is, how far the booking has come, and its next step
 * with the one-tap action when there is one. Arrival and payout sit under it.
 */
function BookingLead({ card, todayKey, onQuick }: { card: BookingCardFacts; todayKey: string; onQuick: (card: BookingCardFacts) => void }) {
  const coverUrl = useEventCoverUrl(card.request.eventId, card.coverObjectId);
  const quick = card.quickAction;
  return (
    <div className="grid gap-3 px-4 pb-4 pt-12 sm:px-5 sm:pb-5">
      <PrismHero
        label={`${card.request.category} booking`}
        title={card.eventName}
        meta={
          <>
            <p>{[card.eventDate ? formatPortalDate(card.eventDate) : "Date to be confirmed", card.arrival?.location].filter(Boolean).join(" · ")}</p>
            <div className="mt-4 max-w-sm"><StepProgress done={card.steps.done} total={card.steps.total} onInk /></div>
          </>
        }
        figure={daysToGoFigure(card.eventDate, todayKey)}
        backdrop={<EventCover eventType={card.eventType} imageUrl={coverUrl} tag={false} className="h-full" />}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm text-ink-foreground/70">{card.done ? "Done" : card.next.owner}</p>
            <p className="mt-0.5 text-base font-semibold">{card.done ? "This booking is complete" : card.next.title}</p>
          </div>
          {quick && !card.done ? (
            <Button type="button" className="shrink-0" onClick={() => onQuick(card)}>
              {quick.kind === "confirm-assignment" ? "Confirm booking" : "Acknowledge schedule"}
            </Button>
          ) : null}
        </div>
      </PrismHero>
      <BookingFacts card={card} />
      {card.money ? <MoneyBar billed={card.money.billed} paid={card.money.released} verb="released" /> : null}
    </div>
  );
}

/** The card's button: a one-tap step does itself; anything with a form opens the booking. */
function NextStepButton({ card, onOpen, onQuick }: { card: BookingCardFacts; onOpen: () => void; onQuick: (card: BookingCardFacts) => void }) {
  const quick = card.quickAction;
  if (quick) {
    return (
      <Button type="button" size="sm" className="relative z-10 ml-auto shrink-0 rounded-md" onClick={() => onQuick(card)}>
        {quick.kind === "confirm-assignment" ? "Confirm booking" : "Acknowledge schedule"}
      </Button>
    );
  }
  return (
    <Button type="button" size="sm" variant={card.yourTurn ? "default" : "outline"} className="relative z-10 ml-auto shrink-0 rounded-md" onClick={onOpen}>
      {card.yourTurn ? "Do it" : "View"}
    </Button>
  );
}

/** When and where to arrive, and the next payout: the two things a supplier checks most. */
function BookingFacts({ card }: { card: BookingCardFacts }) {
  if (!card.arrival && !card.nextPayout) return null;
  return (
    <ul className="grid gap-1 text-xs text-muted-foreground">
      {card.arrival ? (
        <li className="flex items-start gap-1.5"><Clock3 aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0">Arrive {formatPortalDateTime(card.arrival.at)}{card.arrival.location ? ` · ${card.arrival.location}` : ""}</span></li>
      ) : null}
      {card.nextPayout ? (
        <li className="flex items-start gap-1.5"><Wallet aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>Next payout {formatPeso(card.nextPayout.amount)}{card.nextPayout.dueDate ? ` on ${formatPortalDate(card.nextPayout.dueDate)}` : ""}</span></li>
      ) : null}
    </ul>
  );
}

/**
 * The card's cover with the countdown pinned to its corner, so the title row keeps the card's full width and an
 * event name reads on one or two lines instead of three.
 */
function CoverWithCountdown({ card, coverUrl, todayKey }: { card: BookingCardFacts; coverUrl: string | null | undefined; todayKey: string }) {
  return (
    <div className="relative">
      <EventCover eventType={card.eventType} imageUrl={coverUrl} small={card.done} />
      {card.eventDate && !card.done ? <span className="absolute right-3 top-3"><CountdownPill date={card.eventDate} todayKey={todayKey} /></span> : null}
    </div>
  );
}

function BookingCard({ card, todayKey, onOpen, onQuick }: { card: BookingCardFacts; todayKey: string; onOpen: () => void; onQuick: (card: BookingCardFacts) => void }) {
  const { request, next, steps, money } = card;
  const coverUrl = useEventCoverUrl(request.eventId, card.coverObjectId);
  return (
    <EventCard urgent={card.urgent} compact={card.done} cover={<CoverWithCountdown card={card} coverUrl={coverUrl} todayKey={todayKey} />}>
      <EventCardHeader
        onCover
        date={card.eventDate ?? ""}
        title={card.eventName}
        href={supplierWorkTargetHash(request.id)}
        onNavigate={onOpen}
        details={request.category}
        muted={card.done}
      />
      {card.done ? null : (
        <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${card.yourTurn ? "bg-primary-soft" : "bg-muted"}`}>
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">{next.owner}</p>
            <p className="font-semibold text-foreground">{next.title}</p>
          </div>
          <NextStepButton card={card} onOpen={onOpen} onQuick={onQuick} />
        </div>
      )}
      {card.done ? null : <BookingFacts card={card} />}
      {card.done ? null : <StepProgress done={steps.done} total={steps.total} />}
      {money ? <EventCardFooter><MoneyBar billed={money.billed} paid={money.released} verb="released" /></EventCardFooter> : null}
    </EventCard>
  );
}

function BookingSection({ id, title, cards, todayKey, onOpen, onQuick }: { id: string; title: string; cards: BookingCardFacts[]; todayKey: string; onOpen: (id: string) => void; onQuick: (card: BookingCardFacts) => void }) {
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id} className="flex items-baseline gap-2 text-base font-semibold text-foreground">{title}<span className="text-sm font-normal tabular-nums text-muted-foreground">{cards.length}</span></h2>
      <EventCardGrid>{cards.map((card) => <BookingCard key={card.request.id} card={card} todayKey={todayKey} onOpen={() => onOpen(card.request.id)} onQuick={onQuick} />)}</EventCardGrid>
    </section>
  );
}

/**
 * Each booking as a card led by its next step, the supplier's own turns first. The full checklist (assignment,
 * contract, schedule, tasks, readiness, event day) opens in a side panel, full screen on a phone.
 */
export function BookingsPage({ selectedRequests, readinessBoard, readinessNotes, workflowWorkspace, statusNotes, busy, ...handlers }: {
  selectedRequests: PrismSupplierQuoteRequest[];
  readinessBoard: PrismSupplierReadinessBoard | null;
  session: PrismAuthenticatedSession;
  readinessNotes: Record<string, string>;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  statusNotes: Record<string, string>;
  busy: string | null;
} & BookingHandlers) {
  const target = useSupplierWorkTarget(selectedRequests.map((req) => req.id));
  if (!selectedRequests.length) {
    return (
      <Card><CardBody>
        <Empty className="border-0 p-6 md:p-8">
          <EmptyHeader>
            <EmptyMedia variant="icon"><BadgeCheck /></EmptyMedia>
            <EmptyTitle>No active bookings.</EmptyTitle>
            <EmptyDescription>When PMCM selects your quote, the booking appears here for handoff.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </CardBody></Card>
    );
  }
  const todayKey = manilaDateKey();
  const cards = selectedRequests.map((req) => bookingCardFacts(req, readinessBoard?.items.find((item) => item.requestId === req.id), workflowWorkspace?.payables ?? [], todayKey));
  const { yours, others, done } = orderBookingCards(cards);
  const open = cards.find((card) => card.request.id === target.openId);
  const quick = (card: BookingCardFacts) => {
    if (card.quickAction?.kind === "confirm-assignment") handlers.onConfirmAssignment(card.request);
    if (card.quickAction?.kind === "acknowledge-schedule") handlers.onAcknowledgeSchedule(card.request.id, card.quickAction.revision);
  };
  return (
    <div className="grid gap-6">
      <BookingSection id="bookings-yours" title="Needs you" cards={yours} todayKey={todayKey} onOpen={target.open} onQuick={quick} />
      <BookingSection id="bookings-others" title={yours.length ? "Other bookings" : "Bookings"} cards={others} todayKey={todayKey} onOpen={target.open} onQuick={quick} />
      <BookingSection id="bookings-done" title="Done" cards={done} todayKey={todayKey} onOpen={target.open} onQuick={quick} />
      <Sheet open={Boolean(open)} onOpenChange={(next) => { if (!next) target.open(null); }}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">
          {open ? (
            <>
              <SheetHeader className="sr-only">
                <SheetTitle>{open.eventName}</SheetTitle>
                <SheetDescription>{open.request.category}{open.eventDate ? ` · ${formatPortalDate(open.eventDate)}` : ""} · {open.steps.done} of {open.steps.total} steps done</SheetDescription>
              </SheetHeader>
              <BookingLead card={open} todayKey={todayKey} onQuick={quick} />
              <BookingDetail req={open.request} workflowWorkspace={workflowWorkspace} readinessNote={readinessNotes[open.request.id]} statusNote={statusNotes[open.request.id]} busy={busy} handlers={handlers} />
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
