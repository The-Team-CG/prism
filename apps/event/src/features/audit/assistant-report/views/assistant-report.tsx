"use client";

import { useState, type ReactNode } from "react";
import { useResource } from "@prism/portal-query";
import type { EventCategory, PrismAiScorecard } from "@prism/types";
import { LoadingState } from "@prism/ui/components/loading-state";
import { cx } from "@/features/pmcm-kit";
import { assistantReport } from "../data/assistant-report-repository";

const REASON_LABELS: Record<string, string> = {
  already_handled: "Already handled",
  wrong_supplier: "Wrong supplier",
  not_needed: "Not needed",
  other: "Other reason",
  no_reason: "No reason given",
};

const CATEGORY_FILTERS: Array<{ id: EventCategory | null; label: string }> = [
  { id: null, label: "All events" },
  { id: "corporate", label: "Corporate" },
  { id: "gala", label: "Galas" },
  { id: "activation", label: "Launches" },
  { id: "celebration", label: "Celebrations" },
];

function monthLabel(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function shiftMonth(month: string, by: number) {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function Stat({ label, value, detail, tone }: { label: string; value: ReactNode; detail: string; tone?: "good" }) {
  return (
    <div className={cx("grid gap-0.5 rounded-2xl border p-4", tone === "good" ? "border-transparent bg-success-soft" : "border-border bg-card")}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cx("font-heading text-2xl font-semibold tabular-nums", tone === "good" ? "text-success" : "text-foreground")}>{value}</span>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </div>
  );
}

function Lines({ title, rows }: { title: string; rows: Array<{ label: string; value: string }> }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {rows.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nothing yet this month.</p> : (
        <ul className="mt-2 divide-y divide-border">
          {rows.map((row) => <li key={row.label} className="flex justify-between gap-3 py-1.5 text-sm"><span>{row.label}</span><span className="tabular-nums">{row.value}</span></li>)}
        </ul>
      )}
    </section>
  );
}

export function AssistantReportView({ report }: { report: PrismAiScorecard }) {
  const { suggestions, eventDay } = report;
  const decided = suggestions.saidYes + suggestions.notNow + suggestions.ranOutOfTime;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Suggestions you said yes to" value={<>{suggestions.saidYes} <span className="text-base text-muted-foreground">of {decided}</span></>} detail={`${suggestions.notNow} not now · ${suggestions.ranOutOfTime} ran out of time · ${suggestions.untickedSteps} steps unticked`} />
        <Stat label="Small jobs done for you" value={report.doneForYou} detail={`${suggestions.failedSteps} steps didn't go through`} />
        <Stat
          tone={eventDay.medianMinutesToClosed !== null ? "good" : undefined}
          label="Late suppliers sorted on the day"
          value={eventDay.medianMinutesToClosed !== null ? `${eventDay.medianMinutesToClosed} min` : "–"}
          detail={eventDay.medianMinutesToYes !== null ? `Typical time from noticing to closed; a yes came after ${eventDay.medianMinutesToYes} min` : "No closed event-day problems yet"}
        />
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Lines title="The event-day loop" rows={[
          { label: "Late suppliers noticed", value: String(eventDay.noticed) },
          { label: "Someone said yes", value: String(eventDay.saidYes) },
          { label: "Checked in, problem closed", value: String(eventDay.closedAfterArrival) },
          { label: "Still late, sent to PMCM", value: String(eventDay.sentToPmcm) },
          { label: "Nobody answered, sent to PMCM", value: String(eventDay.nobodyAnswered) },
        ]} />
        <Lines title="Why suggestions were turned down" rows={report.notNowReasons.map((entry) => ({ label: REASON_LABELS[entry.reason] ?? entry.reason, value: String(entry.count) }))} />
        <Lines title="Urgent problems handled on time" rows={report.urgentProblems.handled ? [
          { label: "Handled within the target", value: `${report.urgentProblems.onTime} of ${report.urgentProblems.handled}` },
          { label: "Handled late", value: String(report.urgentProblems.late) },
        ] : []} />
        <Lines title="On-time targets" rows={report.onTimeTargets.filter((target) => target.met + target.missed > 0).map((target) => ({
          label: `${target.label} within ${target.hours} hours`,
          value: `${target.met} of ${target.met + target.missed}`,
        }))} />
      </div>
      <p className="text-xs text-muted-foreground">AI use this month: {report.aiUse.runs} model runs, {(report.aiUse.inputTokens + report.aiUse.outputTokens).toLocaleString()} tokens. Each run is in the audit trail.</p>
    </div>
  );
}

export function currentManilaMonth(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit" }).format(now);
}

export function AssistantReport({ initialMonth = currentManilaMonth() }: { initialMonth?: string }) {
  const [month, setMonth] = useState(initialMonth);
  const [category, setCategory] = useState<EventCategory | null>(null);
  const { data, status, error } = useResource(assistantReport, { month, ...(category ? { category } : {}) });
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-foreground" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
          <h2 className="font-heading text-base font-semibold text-foreground">{monthLabel(month)}</h2>
          <button type="button" className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-foreground" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
        </div>
        <div role="group" aria-label="Events" className="flex gap-0.5 rounded-lg bg-muted p-1">
          {CATEGORY_FILTERS.map((option) => (
            <button key={option.label} type="button" aria-pressed={category === option.id} onClick={() => setCategory(option.id)}
              className={cx("rounded-md px-3 py-1 text-xs font-semibold", category === option.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {status === "pending" ? <LoadingState label="Loading the assistant report..." /> : null}
      {status === "error" ? <p role="alert" className="rounded-lg bg-attention-soft p-3 text-sm text-attention">{error.message}</p> : null}
      {data ? <AssistantReportView report={data} /> : null}
    </div>
  );
}
