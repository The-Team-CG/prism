"use client";

import { useState } from "react";
import { CalendarCheck, ChevronRight, MoreHorizontal, ShieldCheck } from "lucide-react";
import type { PrismCoordinatorAssignment, PrismEvent } from "@prism/types";
import { prismCalendarDateKey } from "@prism/types";
import { PrismListRow } from "@prism/ui/action-list";
import { Button } from "@prism/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@prism/ui/components/dropdown-menu";
import { JourneyTrack } from "@prism/ui/event-page";
import { formatPortalDate } from "@prism/ui/format-date";
import { DateTile } from "@prism/ui/overlay";
import { PrismEmptyLine } from "@prism/ui/page-blocks";
import { coordinatorAssignmentHistory, coordinatorAssignmentJourney, type AssignmentHistory, type AssignmentHistoryRow } from "../../model/coordinator-assignment-history";
import type { AssignmentTarget } from "../../view-models/use-coordinator-view-model";
import { AssignmentReasonDialog } from "./coordinator-view-sections";
import { FORM_ALERT } from "./coordinator-view-primitives";

type Asking = { kind: "decline" | "withdraw"; row: AssignmentHistoryRow };

/** "3 coming up · 4 worked · present at every one", with late arrivals and absences named when there are any. */
function recordLine({ record }: AssignmentHistory): string {
  const clean = record.worked > 0 && record.late === 0 && record.absent === 0;
  return [
    `${record.upcoming} coming up`,
    `${record.worked} worked`,
    clean ? "present at every one" : null,
    record.late ? `${record.late} late` : null,
    record.absent ? `${record.absent} absent` : null,
  ].filter(Boolean).join(" · ");
}

function target(row: AssignmentHistoryRow): AssignmentTarget {
  return { eventId: row.assignment.eventId, assignmentId: row.assignment.id };
}

/** One assignment ahead: when, where and as what, its track, and the one thing to do with it. */
function UpcomingRow({ row, venue, filled, busy, todayKey, onConfirm, onAsk, onOpen }: {
  row: AssignmentHistoryRow;
  venue?: string;
  filled: boolean;
  busy: boolean;
  todayKey: string;
  onConfirm: () => void;
  onAsk: (kind: Asking["kind"]) => void;
  onOpen?: () => void;
}) {
  const waiting = row.assignment.status !== "acknowledged";
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-4 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-y-2.5 sm:px-5">
      <span className="sm:row-span-2 sm:self-start">{row.dateKey ? <DateTile date={row.dateKey} /> : <span className="block size-14" />}</span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{row.eventName}</p>
        <p className="truncate text-xs text-muted-foreground">{[row.assignment.role, venue].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="col-span-2 max-w-lg sm:col-span-1 sm:col-start-2"><JourneyTrack bare label={`${row.eventName} progress`} steps={coordinatorAssignmentJourney(row.assignment, row.dateKey, todayKey)} /></div>
      <div className="col-span-2 flex items-center gap-2 sm:col-span-1 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:justify-end">
        {waiting ? (
          <>
            <Button type="button" variant="outline" className="min-h-10" disabled={busy} onClick={() => onAsk("decline")}>Decline</Button>
            <Button type="button" variant={filled ? "default" : "outline"} className="min-h-10" disabled={busy} onClick={onConfirm}>Confirm</Button>
          </>
        ) : (
          <>
            {onOpen ? <Button type="button" variant="outline" className="min-h-10" onClick={onOpen}>Open</Button> : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="icon" variant="ghost" className="size-10" disabled={busy} aria-label={`More for ${row.eventName}`}><MoreHorizontal className="size-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="min-h-10 text-danger" onSelect={() => onAsk("withdraw")}>Withdraw…</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </li>
  );
}

function Group({ id, title, count, children }: { id: string; title: string; count: number; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-border first:border-t-0">
      <h2 id={id} className="flex items-baseline gap-2 px-4 pt-4 text-base font-semibold text-foreground sm:px-5">{title}<span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span></h2>
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

/**
 * Assignments: what PMCM is waiting on the coordinator to answer, then what is confirmed and coming up, each with
 * the same bar track as the client and supplier portals. Past events fold away. Withdrawing sits in a row's menu and
 * asks why.
 */
export function CoordinatorAssignmentsPage({ assignments, events, busy, error, onAnswer, onWithdraw, onOpenEvent }: {
  assignments: PrismCoordinatorAssignment[];
  events: PrismEvent[];
  busy: boolean;
  error: string | null;
  onAnswer: (target: AssignmentTarget, decision: "acknowledged" | "declined", reason?: string) => void;
  onWithdraw: (target: AssignmentTarget, reason: string) => void;
  onOpenEvent: (eventId: string) => void;
}) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const todayKey = prismCalendarDateKey();
  const history = coordinatorAssignmentHistory(assignments, events, todayKey);
  const eventsById = new Map(events.map((item) => [item.id, item]));
  const waiting = history.upcoming.filter((row) => row.assignment.status !== "acknowledged");
  const confirmed = history.upcoming.filter((row) => row.assignment.status === "acknowledged");
  const past = history.past.flatMap((year) => year.rows);
  const canOpen = (row: AssignmentHistoryRow) => eventsById.has(row.assignment.eventId) && !["Replaced", "Declined", "Cancelled by PMCM", "Withdrew"].includes(row.outcome);
  const upcoming = (row: AssignmentHistoryRow, index: number) => (
    <UpcomingRow
      key={row.assignment.id}
      row={row}
      venue={eventsById.get(row.assignment.eventId)?.venue}
      filled={index === 0}
      busy={busy}
      todayKey={todayKey}
      onConfirm={() => onAnswer(target(row), "acknowledged")}
      onAsk={(kind) => setAsking({ kind, row })}
      onOpen={canOpen(row) ? () => onOpenEvent(row.assignment.eventId) : undefined}
    />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-sm text-muted-foreground">{recordLine(history)}</p>
      {error ? <p role="alert" className={FORM_ALERT}>{error}</p> : null}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {waiting.length ? <Group id="assignments-waiting" title="Needs you" count={waiting.length}>{waiting.map(upcoming)}</Group> : null}
        <Group id="assignments-coming-up" title="Coming up" count={confirmed.length}>
          {confirmed.length ? confirmed.map((row) => upcoming(row, -1)) : <li className="px-4 py-4 text-sm text-muted-foreground sm:px-5">Nothing confirmed yet. PMCM assigns you to events here.</li>}
        </Group>
        {past.length ? (
          <details className="group border-t border-border">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm hover:bg-surface-raised sm:px-5 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
              <span className="font-semibold text-foreground">Past events</span>
              <span className="truncate text-muted-foreground">{past.length} · last {past[0].eventName}, {past[0].outcome.toLowerCase()}</span>
            </summary>
            <ul className="divide-y divide-border border-t border-border">
              {past.map((row) => (
                <PrismListRow
                  key={row.assignment.id}
                  icon={CalendarCheck}
                  tone={row.tone}
                  title={row.eventName}
                  meta={[row.dateKey ? formatPortalDate(row.dateKey) : "Date to be confirmed", row.assignment.role, row.assignment.withdrawalReason || row.assignment.replacementReason || null].filter(Boolean).join(" · ")}
                  status={row.outcome}
                  action={canOpen(row) ? "Open" : undefined}
                  onOpen={canOpen(row) ? () => onOpenEvent(row.assignment.eventId) : undefined}
                />
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      <PrismEmptyLine icon={ShieldCheck} className="text-xs">Only your work shows here. PMCM&apos;s costs, audit records and private supplier notes never do.</PrismEmptyLine>
      <AssignmentReasonDialog
        kind={asking?.kind ?? "decline"}
        open={asking !== null}
        onOpenChange={(next) => { if (!next) setAsking(null); }}
        eventName={asking?.row.eventName ?? ""}
        eventDate={asking?.row.dateKey}
        busy={busy}
        onSubmit={(reason) => {
          if (!asking) return;
          if (asking.kind === "withdraw") onWithdraw(target(asking.row), reason);
          else onAnswer(target(asking.row), "declined", reason);
        }}
      />
    </div>
  );
}
