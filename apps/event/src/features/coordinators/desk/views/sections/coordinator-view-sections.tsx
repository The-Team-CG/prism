"use client";

import { useState } from "react";
import { CalendarClock, CalendarX, UserMinus } from "lucide-react";
import { FormDialog } from "@prism/ui/overlay";
import { FIELD_AREA, FIELD_LABEL } from "./coordinator-view-primitives";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { CoordinatorEmpty } from "./coordinator-blocks";
import type { PrismCoordinatorRoleView } from "@prism/types";
import { LiveOpsScheduleDesk } from "@/features/live-ops/schedule";
import { CoordinatorRunSheet } from "./coordinator-run-sheet";
import { HandoffBriefPanel } from "@/features/live-ops/handoff-brief";
import { cn } from "@/app/components/ui/utils";

export type {
  CoordinatorOperatorActionsModel,
  CoordinatorReassignmentModel,
  CoordinatorTaskActionsModel,
} from "./coordinator-operator-sections";

/** Why the coordinator declines or withdraws: a required reason, with what withdrawing late means for PMCM. */
export function AssignmentReasonDialog({ kind, open, onOpenChange, eventName, eventDate, busy, onSubmit }: {
  kind: "decline" | "withdraw";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventName: string;
  eventDate?: string | null;
  busy: boolean;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const decline = kind === "decline";
  const hoursLeft = eventDate ? (Date.parse(`${eventDate.slice(0, 10)}T00:00:00+08:00`) - Date.now()) / 3_600_000 : null;
  const late = !decline && hoursLeft !== null && hoursLeft < 48;
  return (
    <FormDialog
      icon={decline ? CalendarX : UserMinus}
      tone="danger"
      open={open}
      onOpenChange={(next) => { if (!next) setReason(""); onOpenChange(next); }}
      title={decline ? "Decline this assignment?" : "Withdraw from this event?"}
      description={eventName}
      submitLabel={decline ? "Decline" : "Withdraw"}
      busy={busy}
      canSubmit={Boolean(reason.trim())}
      dirty={Boolean(reason.trim())}
      onSubmit={(event) => { event.preventDefault(); onSubmit(reason.trim()); setReason(""); onOpenChange(false); }}
    >
      <div className="grid gap-3">
        {late ? <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">This is within 48 hours of the event: PMCM has to find a replacement fast, so call them as well.</p> : null}
        <label className="grid gap-1.5">
          <span className={FIELD_LABEL}>Why</span>
          <textarea aria-label={decline ? "Why you are declining" : "Why you are withdrawing"} required value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className={FIELD_AREA} />
        </label>
      </div>
    </FormDialog>
  );
}

/** Confirm or decline an assignment PMCM is waiting on, or withdraw from a confirmed one. Reasons are asked for in a dialog. */
export function CoordinatorAssignmentActions({ status, eventName, eventDate, busy, onAcknowledge, onDecline, onWithdraw }: {
  status?: string;
  eventName: string;
  eventDate?: string | null;
  busy: boolean;
  onAcknowledge: () => void;
  onDecline: (reason: string) => void;
  onWithdraw: (reason: string) => void;
}) {
  const [asking, setAsking] = useState<"decline" | "withdraw" | null>(null);
  if (!status) return null;
  const open = status !== "acknowledged" && status !== "declined";
  return (
    <div className="flex flex-wrap gap-2">
      {open ? <Button className="min-h-11 font-semibold" onClick={() => onAcknowledge()} disabled={busy}>Confirm assignment</Button> : null}
      {open ? <Button variant="outline" className="min-h-11" onClick={() => setAsking("decline")} disabled={busy}>Decline</Button> : null}
      <Button variant="ghost" className="min-h-11" onClick={() => setAsking("withdraw")} disabled={busy}>Withdraw</Button>
      <AssignmentReasonDialog
        kind={asking ?? "decline"}
        open={asking !== null}
        onOpenChange={(next) => { if (!next) setAsking(null); }}
        eventName={eventName}
        eventDate={eventDate}
        busy={busy}
        onSubmit={(reason) => (asking === "withdraw" ? onWithdraw(reason) : onDecline(reason))}
      />
    </div>
  );
}

function RunSheetNotPublished({ onCheckAgain }: { onCheckAgain?: () => void }) {
  return (
    <CoordinatorEmpty
      icon={CalendarClock}
      title="PMCM hasn't published the run sheet for this event yet."
      action={onCheckAgain ? <Button variant="outline" size="sm" className="min-h-10" onClick={onCheckAgain}>Check again</Button> : undefined}
      className="border-0 px-0 py-0 sm:px-0"
    >
      It appears here as soon as they do.
    </CoordinatorEmpty>
  );
}

const RUN_SHEET_VIEWS = [
  { id: "run-sheet", label: "Live", short: "Live", description: "The programme as it runs." },
  { id: "brief", label: "Handoff brief", short: "Handoff", description: "What the last shift left for you, and what to pass on." },
  { id: "reports", label: "Schedule and reports", short: "Reports", description: "The full schedule and the shift reports you file for PMCM." },
] as const;
type RunSheetView = (typeof RUN_SHEET_VIEWS)[number]["id"];

/** The run sheet page: the live programme, the handoff brief, or the schedule and shift reports. */
export function CoordinatorTimelineCard({ roleView, readOnly = false, onCheckAgain }: {
  roleView: PrismCoordinatorRoleView | null;
  readOnly?: boolean;
  onCheckAgain?: () => void;
}) {
  const [view, setView] = useState<RunSheetView>("run-sheet");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div role="group" aria-label="Run sheet views" className="grid grid-cols-3 rounded-lg bg-muted p-1 sm:inline-grid sm:w-fit">
        {RUN_SHEET_VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={view === item.id}
            title={item.description}
            aria-label={item.label}
            onClick={() => setView(item.id)}
            className={cn(
              "min-h-10 truncate rounded-md px-3 text-sm font-medium transition focus-visible:ring-2 focus-visible:ring-ring",
              view === item.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="sm:hidden">{item.short}</span><span className="max-sm:hidden">{item.label}</span>
          </button>
        ))}
      </div>
      <fieldset disabled={readOnly} hidden={view !== "run-sheet"} className="min-w-0">
        {roleView?.schedule?.authored ? (
          <CoordinatorRunSheet roleView={roleView} />
        ) : roleView ? (
          <div className="rounded-xl border border-border bg-card p-4 sm:p-5"><RunSheetNotPublished onCheckAgain={onCheckAgain} /></div>
        ) : (
          <LoadingState label="Loading the run sheet." />
        )}
      </fieldset>
      {roleView ? <fieldset disabled={readOnly} hidden={view !== "brief"} className="min-w-0"><HandoffBriefPanel eventId={roleView.event.id} defaultOpen /></fieldset> : null}
      {roleView ? (
        <fieldset disabled={readOnly} hidden={view !== "reports"} className="min-w-0">
          <LiveOpsScheduleDesk
            eventId={roleView.event.id}
            assignments={roleView.coordinatorAssignments}
            canManageSchedule={Boolean(roleView.isDesignatedOperator)}
            canReplyToReports={false}
            canSubmitReports
            coordinatorScope
          />
        </fieldset>
      ) : null}
    </div>
  );
}
