"use client";

import { useState, type ReactNode } from "react";
import { useResource } from "@prism/portal-query";
import type { EventCategory, PrismAiScorecard } from "@prism/types";
import { LoadingState } from "@prism/ui/components/loading-state";
import { Badge } from "@prism/ui/components/badge";
import { Card, CardContent, CardHeader } from "@prism/ui/components/card";
import { Progress } from "@prism/ui/components/progress";
import { cx } from "@/features/pmcm-kit";
import { assistantReport } from "../data/assistant-report-repository";
import { ErrorState } from "@prism/ui/components/error-state";
import { errorText } from "@prism/ui/error-text";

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

const REASON_COLOR: Record<string, string> = {
  already_handled: "var(--chart-2)",
  wrong_supplier: "var(--chart-4)",
  not_needed: "var(--chart-1)",
  other: "var(--chart-3)",
  no_reason: "var(--border-strong)",
};

const RING_RADIUS = 42;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function ReportCard({ title, description, footer, children }: { title: string; description?: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-0">
      <CardHeader className="pb-4">
        <h3 className="font-heading text-base font-semibold text-foreground">{title}</h3>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </CardHeader>
      <CardContent className="flex-1">{children}</CardContent>
      {footer ? <div className="border-t border-border px-6 py-3 text-xs text-muted-foreground">{footer}</div> : null}
    </Card>
  );
}

function Stat({ label, value, badge, detail }: { label: string; value: ReactNode; badge?: ReactNode; detail: string }) {
  return (
    <Card className="gap-0">
      <div className="flex items-start justify-between gap-3 px-6 pt-5">
        <span className="text-sm text-muted-foreground">{label}</span>
        {badge}
      </div>
      <div className="px-6 pt-2 pb-5 font-heading text-3xl font-semibold tabular-nums text-foreground">{value}</div>
      <div className="border-t border-border px-6 py-3 text-xs text-muted-foreground">{detail}</div>
    </Card>
  );
}

function Empty() {
  return <p className="text-sm text-muted-foreground">Nothing yet this month.</p>;
}

function EventDayFunnel({ eventDay }: { eventDay: PrismAiScorecard["eventDay"] }) {
  const rows = [
    { label: "Late suppliers noticed", value: eventDay.noticed, leak: null },
    { label: "Someone said yes", value: eventDay.saidYes, leak: eventDay.nobodyAnswered ? `${eventDay.nobodyAnswered} nobody answered, sent to PMCM` : null },
    { label: "Checked in, problem closed", value: eventDay.closedAfterArrival, leak: eventDay.sentToPmcm ? `${eventDay.sentToPmcm} still late, sent to PMCM` : null },
  ];
  return (
    <ul className="grid gap-3" aria-label="The event-day loop">
      {rows.map((row) => {
        const width = percent(row.value, eventDay.noticed);
        const inside = width >= 12;
        return (
          <li key={row.label} className="grid gap-1.5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center sm:gap-x-3">
            <span className="text-sm text-foreground">{row.label}</span>
            <span className="flex h-8 items-center gap-2 rounded bg-muted">
              {width > 0 ? (
                <span className="flex h-full items-center rounded bg-primary px-2.5 text-sm font-semibold tabular-nums text-primary-foreground" style={{ width: `${width}%` }}>{inside ? row.value : null}</span>
              ) : null}
              {inside ? null : <span className={cx("text-sm font-semibold tabular-nums text-muted-foreground", width === 0 && "pl-2.5")}>{row.value}</span>}
            </span>
            {row.leak ? <span className="text-xs text-attention sm:col-start-2">{row.leak}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}

function TargetRing({ label, met, total }: { label: string; met: number; total: number }) {
  const share = total > 0 ? met / total : 0;
  return (
    <li className="grid justify-items-center gap-2 text-center">
      <svg viewBox="0 0 104 104" className="size-24" role="img" aria-label={`${label}: ${met} of ${total}`}>
        <circle cx="52" cy="52" r={RING_RADIUS} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle cx="52" cy="52" r={RING_RADIUS} fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-primary"
          strokeDasharray={`${RING_LENGTH * share} ${RING_LENGTH}`} transform="rotate(-90 52 52)" />
        <text x="52" y="52" textAnchor="middle" className="fill-foreground font-heading text-xl font-semibold tabular-nums">{percent(met, total)}%</text>
        <text x="52" y="70" textAnchor="middle" className="fill-muted-foreground text-xs tabular-nums">{met} of {total}</text>
      </svg>
      <span className="text-xs text-foreground">{label}</span>
    </li>
  );
}

function FollowUp({ label, count }: { label: string; count: PrismAiScorecard["followUps"]["quoteReminders"] }) {
  return (
    <li className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-foreground">{label}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground"><span className="font-semibold text-foreground">{count.worked}</span> of {count.checked}</span>
      </div>
      <Progress value={percent(count.worked, count.checked)} aria-label={`${label}: ${count.worked} of ${count.checked}`} />
    </li>
  );
}

function ReasonsBreakdown({ reasons }: { reasons: PrismAiScorecard["notNowReasons"] }) {
  const total = reasons.reduce((sum, entry) => sum + entry.count, 0);
  return (
    <div className="grid gap-4">
      <div className="flex h-3.5 gap-0.5 overflow-hidden rounded" role="img" aria-label={reasons.map((entry) => `${REASON_LABELS[entry.reason] ?? entry.reason} ${entry.count}`).join(", ")}>
        {reasons.map((entry) => <span key={entry.reason} style={{ flexGrow: entry.count, background: REASON_COLOR[entry.reason] ?? "var(--border-strong)" }} />)}
      </div>
      <ul className="divide-y divide-border">
        {reasons.map((entry) => (
          <li key={entry.reason} className="grid grid-cols-[1fr_auto_3rem] items-center gap-3 py-2 text-sm">
            <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: REASON_COLOR[entry.reason] ?? "var(--border-strong)" }} />{REASON_LABELS[entry.reason] ?? entry.reason}</span>
            <span className="tabular-nums">{entry.count}</span>
            <span className="text-right tabular-nums text-muted-foreground">{percent(entry.count, total)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function eventDayDetail(eventDay: PrismAiScorecard["eventDay"]): string {
  const yes = eventDay.medianMinutesToYes !== null ? `a yes came after ${eventDay.medianMinutesToYes} min` : null;
  if (eventDay.medianMinutesToClosed !== null) return `Typical time from noticing to closed${yes ? `; ${yes}` : ""}`;
  return yes ? `None closed yet; ${yes}` : "No closed event-day problems yet";
}

function reportTargets(report: PrismAiScorecard) {
  return [
    ...report.onTimeTargets.filter((target) => target.met + target.missed > 0).map((target) => ({ label: `${target.label} within ${target.hours} hours`, met: target.met, total: target.met + target.missed })),
    ...(report.urgentProblems.handled ? [{ label: "Urgent problems handled within the target", met: report.urgentProblems.onTime, total: report.urgentProblems.handled }] : []),
  ];
}

function FollowUpsCard({ followUps }: { followUps: PrismAiScorecard["followUps"] }) {
  const { quoteReminders, stillReviewing } = followUps;
  return (
    <ReportCard title="Did it work?" description="Checked after P.R.I.S.M acted">
      {quoteReminders.checked || stillReviewing.checked ? (
        <ul className="grid gap-4">
          {quoteReminders.checked ? <FollowUp label="Reminded suppliers quoted by the due time" count={quoteReminders} /> : null}
          {stillReviewing.checked ? <FollowUp label="PMCM replied by the time the client was told" count={stillReviewing} /> : null}
        </ul>
      ) : <p className="text-sm text-muted-foreground">Nothing checked yet this month.</p>}
    </ReportCard>
  );
}

export function AssistantReportView({ report }: { report: PrismAiScorecard }) {
  const { suggestions, eventDay } = report;
  const decided = suggestions.saidYes + suggestions.notNow + suggestions.ranOutOfTime;
  const targets = reportTargets(report);
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Stat
          label="Suggestions you said yes to"
          value={<>{suggestions.saidYes} <span className="text-base font-normal text-muted-foreground">of {decided}</span></>}
          badge={decided > 0 ? <Badge>{percent(suggestions.saidYes, decided)}%</Badge> : undefined}
          detail={`${suggestions.notNow} not now · ${suggestions.ranOutOfTime} ran out of time · ${suggestions.untickedSteps} steps unticked`}
        />
        <Stat label="Small jobs done for you" value={report.doneForYou} detail={`${suggestions.failedSteps} steps didn't go through`} />
        <Stat
          label="Late suppliers sorted on the day"
          value={eventDay.medianMinutesToClosed !== null ? <>{eventDay.medianMinutesToClosed} min</> : "–"}
          detail={eventDayDetail(eventDay)}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <ReportCard title="The event-day loop" description="Late suppliers this month, from noticed to closed"
          footer={eventDay.noticed ? `${eventDay.closedAfterArrival} of ${eventDay.noticed} closed without PMCM stepping in` : undefined}>
          {eventDay.noticed ? <EventDayFunnel eventDay={eventDay} /> : <Empty />}
        </ReportCard>
        <ReportCard title="On-time targets" description="Share handled within each target">
          {targets.length ? <ul className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-4">{targets.map((target) => <TargetRing key={target.label} {...target} />)}</ul> : <Empty />}
        </ReportCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <FollowUpsCard followUps={report.followUps} />
        <ReportCard title="Why suggestions were turned down" description={`${suggestions.notNow} Not now answers this month`}>
          {report.notNowReasons.length ? <ReasonsBreakdown reasons={report.notNowReasons} /> : <Empty />}
        </ReportCard>
        <ReportCard title="AI use" description="Model runs behind this month's suggestions" footer="Each run is in the audit trail.">
          <dl className="grid grid-cols-2 gap-4">
            <div className="grid gap-1"><dt className="text-xs text-muted-foreground">Model runs</dt><dd className="font-heading text-3xl font-semibold tabular-nums">{report.aiUse.runs}</dd></div>
            <div className="grid gap-1"><dt className="text-xs text-muted-foreground">Tokens</dt><dd className="font-heading text-3xl font-semibold tabular-nums">{(report.aiUse.inputTokens + report.aiUse.outputTokens).toLocaleString()}</dd></div>
          </dl>
        </ReportCard>
      </div>
    </div>
  );
}

export function currentManilaMonth(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit" }).format(now);
}

export function AssistantReport({ initialMonth = currentManilaMonth() }: { initialMonth?: string }) {
  const [month, setMonth] = useState(initialMonth);
  const [category, setCategory] = useState<EventCategory | null>(null);
  const { data, status, error, retry } = useResource(assistantReport, { month, ...(category ? { category } : {}) });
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
      {status === "pending" ? <LoadingState label="Loading the assistant report…" shape="cards" /> : null}
      {status === "error" ? <ErrorState title="Couldn't load the assistant report" description={errorText(error, "Try again in a moment.")} onRetry={retry} framed /> : null}
      {data ? <AssistantReportView report={data} /> : null}
    </div>
  );
}
