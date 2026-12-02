"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import type { PrismCoordinatorRoleView, PrismRunSheetGuestOperations } from "@prism/types";
import { coordinatorRoleLabel } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { formatPortalDate, formatPortalTime } from "@prism/ui/format-date";
import { cn } from "@/app/components/ui/utils";
import { useRunSheetViewModel } from "@/features/live-ops/schedule";
import { coordinatorRunSheetLines, filterRunSheetLines, runSheetNowIndex, type RunSheetFilter, type RunSheetLine } from "../../model/coordinator-run-sheet";

const FILTERS: Array<{ id: RunSheetFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "mine", label: "Mine" },
  { id: "programme", label: "Programme" },
  { id: "suppliers", label: "Suppliers" },
];

/** Guests in one line: how many are expected, the roster checks, and whether walk-ins are open. */
function guestLine(guests: PrismRunSheetGuestOperations | null): string | null {
  if (!guests) return null;
  const platform = guests.registrationPlatform;
  const walkIn = guests.walkIn;
  return [
    platform ? `${platform.expectedPaxMin}–${platform.expectedPaxMax} guests expected` : null,
    `${guests.rosterVerification.verified} verified · ${guests.rosterVerification.pending} pending`,
    walkIn ? (walkIn.policy === "threshold" && walkIn.threshold !== null ? `walk-ins up to ${walkIn.threshold}` : `walk-ins ${walkIn.policy}`) : null,
  ].filter(Boolean).join(" · ");
}

const DOT: Record<RunSheetLine["state"], string> = {
  done: "border-success bg-success",
  current: "border-primary bg-primary ring-4 ring-primary-soft",
  late: "border-attention bg-card",
  next: "border-border bg-card",
};

function minutesLeft(endAt: string | null, now: Date): number | null {
  if (!endAt) return null;
  const left = Math.ceil((Date.parse(endAt) - now.getTime()) / 60_000);
  return Number.isFinite(left) && left > 0 ? left : null;
}

function LineTime({ line }: { line: RunSheetLine }) {
  const tone = line.state === "late" ? "text-attention" : "text-foreground";
  return (
    <time dateTime={line.at} className={cn("pt-3 text-right text-sm font-semibold tabular-nums", line.state === "current" ? "text-primary" : tone)}>
      {formatPortalTime(line.at, "")}
      {line.endAt ? <span className="block text-xs font-normal text-muted-foreground">to {formatPortalTime(line.endAt, "")}</span> : null}
    </time>
  );
}

function formatLeft(left: number): string {
  return left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`;
}

/** The line's title, marked Yours, Late or Not started, with the time left on the running one. */
function LineTitle({ line, now }: { line: RunSheetLine; now: Date }) {
  const left = line.state === "current" ? minutesLeft(line.endAt, now) : null;
  return (
    <div className="flex items-baseline gap-2">
      <p className={cn("min-w-0 text-sm font-semibold", line.state === "done" ? "text-muted-foreground" : "text-foreground")}>
        {line.title}
        {line.mine ? <span className="ml-1.5 text-xs font-semibold text-primary">Yours</span> : null}
        {line.state === "late" ? <span className="ml-1.5 text-xs font-semibold text-attention">{line.kind === "task" ? "Late" : "Not started"}</span> : null}
      </p>
      {left !== null ? <span className="ml-auto shrink-0 text-xs font-semibold text-primary">{formatLeft(left)} left</span> : null}
    </div>
  );
}

function Line({ line, now, last }: { line: RunSheetLine; now: Date; last: boolean }) {
  const current = line.state === "current";
  return (
    <li className="grid grid-cols-[4.25rem_1rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_1rem_minmax(0,1fr)]" data-state={line.state}>
      <LineTime line={line} />
      <span aria-hidden className="relative">
        <span className={cn("absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2", line.state === "done" ? "bg-success" : "bg-border", last && "bottom-auto h-4")} />
        <span className={cn("absolute top-4 left-1/2 size-3 -translate-x-1/2 rounded-full border-2", DOT[line.state])} />
      </span>
      <div className={cn("min-w-0", current ? "my-1 rounded-xl bg-primary-soft px-3 py-2.5" : cn("py-2.5", !last && "border-b border-border"))}>
        <LineTitle line={line} now={now} />
        {line.detail ? <p className="truncate text-xs text-muted-foreground">{line.detail}</p> : null}
        {line.suppliers.length ? <p className="text-xs text-muted-foreground">{line.suppliers.join(", ")}</p> : null}
      </div>
    </li>
  );
}

function NowLine({ now }: { now: Date }) {
  return (
    <li role="separator" aria-label={`Now ${formatPortalTime(now.toISOString(), "")}`} className="grid grid-cols-[4.25rem_1rem_minmax(0,1fr)] items-center gap-x-3 py-1 sm:grid-cols-[5.5rem_1rem_minmax(0,1fr)]">
      <span className="text-right text-xs font-bold text-primary">Now<span className="max-sm:hidden"> {formatPortalTime(now.toISOString(), "")}</span></span>
      <span aria-hidden className="col-span-2 h-0.5 bg-primary" />
    </li>
  );
}

type RunSheetVm = ReturnType<typeof useRunSheetViewModel>;
type LoadedRunSheet = NonNullable<RunSheetVm["runSheet"]>;

/** "Day 1 · 12 Dec · 120 of 300 guests in" above the timeline. */
function runSheetFacts(runSheet: LoadedRunSheet | null): string | null {
  if (!runSheet) return null;
  return [[runSheet.day.label, formatPortalDate(runSheet.day.dayDate)].filter(Boolean).join(" · "), guestLine(runSheet.guestOperations)].filter(Boolean).join(" · ");
}

function dayLabel(day: LoadedRunSheet["days"][number]): string {
  return day.label ? `${day.label} · ${formatPortalDate(day.dayDate)}` : formatPortalDate(day.dayDate);
}

/** Pick the day when the run sheet covers more than one. */
function DaySelect({ vm, runSheet }: { vm: RunSheetVm; runSheet: LoadedRunSheet | null }) {
  if (!runSheet || runSheet.days.length <= 1) return null;
  return (
    <Select value={vm.selectedDayId ?? runSheet.day.id} onValueChange={vm.selectDay}>
      <SelectTrigger aria-label="Run sheet day" className="h-9 min-w-40 bg-card text-sm"><SelectValue /></SelectTrigger>
      <SelectContent>
        {runSheet.days.map((day) => <SelectItem key={day.id} value={day.id}>{dayLabel(day)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function FilterButtons({ filters, filter, onPick }: { filters: typeof FILTERS; filter: RunSheetFilter; onPick: (filter: RunSheetFilter) => void }) {
  return (
    <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
      {filters.map((item) => (
        <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => onPick(item.id)}
          className={cn("min-h-9 rounded-full border px-3 text-sm font-medium", filter === item.id ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** The lines in order, with the now line where it falls (or after the last). */
function Timeline({ shown, nowIndex, now }: { shown: RunSheetLine[]; nowIndex: number; now: Date }) {
  return (
    <ol aria-label="Run sheet">
      {shown.flatMap((line, index) => [
        ...(index === nowIndex ? [<NowLine key="now" now={now} />] : []),
        <Line key={line.id} line={line} now={now} last={index === shown.length - 1} />,
      ])}
      {nowIndex === shown.length ? <NowLine key="now" now={now} /> : null}
    </ol>
  );
}

/**
 * The coordinator's live run sheet: one timeline with a "now" line and the running segment highlighted, suppliers
 * moving together on one line, and the coordinator's own items marked. Filters narrow it to mine, the programme, or
 * suppliers.
 */
export function CoordinatorRunSheet({ roleView }: { roleView: PrismCoordinatorRoleView }) {
  const vm = useRunSheetViewModel(roleView.event.id);
  const [filter, setFilter] = useState<RunSheetFilter>("all");
  const runSheet = vm.runSheet;
  const me = { role: coordinatorRoleLabel(roleView.role), name: roleView.assignment.coordinatorName };
  const lines = runSheet ? coordinatorRunSheetLines(runSheet.entries, vm.now, me) : [];
  const shown = filterRunSheetLines(lines, filter);
  const filters = FILTERS.filter((item) => item.id !== "suppliers" || runSheet?.supplierWindowsVisible);
  const facts = runSheetFacts(runSheet);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {facts ? <p className="text-sm text-muted-foreground">{facts}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <FilterButtons filters={filters} filter={filter} onPick={setFilter} />
        <div className="ml-auto flex items-center gap-2">
          <DaySelect vm={vm} runSheet={runSheet} />
          <Button type="button" size="icon" variant="ghost" className="size-9" aria-label="Refresh the run sheet" disabled={vm.loading} onClick={() => void vm.reload()}><RefreshCw className="size-4" /></Button>
        </div>
      </div>
      <div className="rounded-2xl border border-border bg-card px-3 py-2 sm:px-5">
        {vm.loading && !runSheet ? <LoadingState label="Loading the run sheet…" className="py-3" /> : null}
        {vm.error ? <p role="alert" className="py-3 text-sm text-danger">{vm.error}</p> : null}
        {runSheet && shown.length === 0 ? <p className="py-4 text-sm text-muted-foreground">{filter === "mine" ? "Nothing on the run sheet names you or your role." : "Nothing here for this day."}</p> : null}
        {shown.length ? <Timeline shown={shown} nowIndex={runSheetNowIndex(shown, vm.now)} now={vm.now} /> : null}
      </div>
    </div>
  );
}
