"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Phone, Sparkles } from "lucide-react";
import type { PrismAiEventSuggestion } from "@prism/types";
import { useInvalidate, useResource } from "@prism/portal-query";
import { formatPortalTime } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { Checkbox } from "@prism/ui/components/checkbox";
import { cx } from "@/features/pmcm-kit";
import { coordinatorSuggestionDecisionRepository, suggestionDecisionRepository } from "@/features/command-inbox/decide-suggestion/data/suggestion-decision-repository";
import { DECLINE_REASON_LABELS } from "@/features/command-inbox/decide-suggestion/model/suggestion-decision";
import { useSuggestionDecisionViewModel } from "@/features/command-inbox/decide-suggestion/view-models/use-suggestion-decision-view-model";
import { eventDaySuggestions, type EventDayAudience } from "../data/event-day-suggestions-repository";
import { eventDayTimeline, isSettled, type TimelineTone } from "../model/event-day-timeline";
import { lateSupplierClock } from "../model/late-supplier-clock";

const DOT: Record<TimelineTone, string> = { prism: "bg-primary", person: "bg-border-strong", done: "bg-success", warning: "bg-attention" };
const EVENT_DAY_REASONS = DECLINE_REASON_LABELS.filter(({ reason }) => reason !== "wrong_supplier");

const CLOCK_TICK_MS = 15_000;
const RING_RADIUS = 24;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function CountdownRing({ minutesLeft, shareLeft }: { minutesLeft: number; shareLeft: number }) {
  return (
    <svg viewBox="0 0 56 56" className="size-14 shrink-0" role="img" aria-label={`${minutesLeft} ${minutesLeft === 1 ? "minute" : "minutes"} left to decide`}>
      <circle cx="28" cy="28" r={RING_RADIUS} fill="none" strokeWidth="5" className="stroke-danger-soft" />
      <circle cx="28" cy="28" r={RING_RADIUS} fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-danger"
        strokeDasharray={`${RING_LENGTH * shareLeft} ${RING_LENGTH}`} transform="rotate(-90 28 28)" />
      <text x="28" y="28" textAnchor="middle" className="fill-foreground font-heading text-base font-semibold tabular-nums">{minutesLeft}</text>
      <text x="28" y="40" textAnchor="middle" className="fill-muted-foreground text-3xs">min</text>
    </svg>
  );
}

function LateTrack({ dueAt, noticedAt, decideBy, track }: { dueAt: string; noticedAt: string; decideBy: string; track: { noticed: number; now: number } }) {
  return (
    <div className="grid gap-2">
      <p className="text-xs font-semibold text-muted-foreground">How late</p>
      <div className="relative h-10" aria-hidden>
        <span className="absolute inset-x-0 top-2.5 h-1.5 rounded-full bg-muted" />
        <span className="absolute left-0 top-2.5 h-1.5 rounded-full bg-danger" style={{ width: `${track.now * 100}%` }} />
        <span className="absolute left-0 top-1.5 size-3.5 rounded-full border-2 border-danger bg-card" />
        <span className="absolute top-1.5 size-3.5 -translate-x-1/2 rounded-full border-2 border-danger bg-card" style={{ left: `${track.noticed * 100}%` }} />
        <span className="absolute top-0.5 size-5 -translate-x-1/2 rounded-full border-[3px] border-card bg-danger shadow-[0_0_0_1px_var(--color-danger)]" style={{ left: `${track.now * 100}%` }} />
        <span className="absolute right-0 top-1.5 h-3.5 w-0.5 bg-foreground" />
      </div>
      <p className="flex justify-between gap-2 text-2xs tabular-nums text-muted-foreground">
        <span>Due {formatPortalTime(dueAt)}</span>
        <span>Noticed {formatPortalTime(noticedAt)}</span>
        <span className="font-semibold text-foreground">Decide by {formatPortalTime(decideBy)}</span>
      </p>
    </div>
  );
}

function SupplierContact({ supplier }: { supplier: NonNullable<PrismAiEventSuggestion["supplier"]> }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">{initials(supplier.name)}</span>
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-sm font-semibold text-foreground">{supplier.contactName ?? supplier.name}</span>
        <span className="truncate text-xs tabular-nums text-muted-foreground">{supplier.phone ?? "No phone number on their supplier record"}</span>
      </span>
      {supplier.phone ? (
        <a href={`tel:${supplier.phone.replace(/[^+\d]/g, "")}`} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md border border-border-strong bg-card px-4 text-sm font-semibold text-foreground shadow-xs hover:bg-muted sm:h-9">
          <Phone aria-hidden className="size-4" />Call
        </a>
      ) : null}
    </div>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "").join("");
}

function PendingCard({ suggestion, audience, onDecided }: { suggestion: PrismAiEventSuggestion; audience: EventDayAudience; onDecided: () => void }) {
  const model = useSuggestionDecisionViewModel({
    suggestionId: suggestion.id,
    steps: suggestion.steps.map((step) => ({ ...step, message: null })),
    onDecided,
    repository: audience === "pmcm" ? suggestionDecisionRepository : coordinatorSuggestionDecisionRepository,
  });
  const nowMs = useNow();
  const supplier = suggestion.supplier;
  const clock = lateSupplierClock({ dueAt: supplier?.dueAt ?? null, noticedAt: suggestion.createdAt, decideBy: suggestion.decideBy, nowMs });
  return (
    <section aria-label={suggestion.label} className="overflow-hidden rounded-lg border border-danger/35 bg-card shadow-[0_0_0_3px_var(--color-danger-soft)]">
      <div className="flex items-center gap-3 border-b border-border p-4">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger-soft text-danger"><AlertTriangle className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="font-heading text-base font-semibold text-foreground">{suggestion.label}</h3>
            {clock.minutesLate ? <span className="inline-flex h-6 items-center rounded-md bg-danger-soft px-2 text-xs font-medium text-danger">{clock.minutesLate} min late</span> : null}
          </div>
          <p className="text-xs text-muted-foreground">{suggestion.why}</p>
        </div>
        {clock.minutesLeft !== null ? <CountdownRing minutesLeft={clock.minutesLeft} shareLeft={clock.shareLeft} /> : null}
      </div>
      <div className="grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {supplier ? (
          <div className="grid content-start gap-4 border-border p-4 max-md:border-b md:border-r">
            {clock.track && suggestion.decideBy ? <LateTrack dueAt={supplier.dueAt} noticedAt={suggestion.createdAt} decideBy={suggestion.decideBy} track={clock.track} /> : null}
            <SupplierContact supplier={supplier} />
          </div>
        ) : null}
        <div className={cx("grid content-start gap-3 bg-background/60 p-4", !supplier && "md:col-span-2")}>
          <p className="flex items-center gap-2 text-xs font-semibold text-foreground"><Sparkles aria-hidden className="size-3.5 text-primary" />If you say yes, P.R.I.S.M will</p>
          <ul className="grid gap-2">
            {model.steps.map((step) => {
              const id = `${suggestion.id}-step-${step.step}`;
              return (
                <li key={step.step} className="flex items-start gap-2.5">
                  <Checkbox id={id} checked={!model.skipped.has(step.step)} disabled={model.busy || model.decided} onCheckedChange={() => model.toggleStep(step.step)} className="mt-0.5" />
                  <label htmlFor={id} className="text-sm text-foreground">{step.label}</label>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">Then it checks again 15 minutes later and tells you.</p>
          {model.error ? <p role="alert" className="rounded-lg bg-attention-soft p-3 text-sm text-attention">{model.error}</p> : null}
          {model.decided ? (
            <Button className="h-12 w-full text-base" onClick={() => void model.retry()} disabled={model.busy}>Try again</Button>
          ) : model.choosingReason ? (
            <div className="flex flex-wrap gap-2">
              {EVENT_DAY_REASONS.map(({ reason, label }) => (
                <Button key={reason} variant="outline" size="sm" disabled={model.busy} onClick={() => void model.decline(reason)}>{label}</Button>
              ))}
              <Button variant="ghost" size="sm" disabled={model.busy} onClick={model.cancelReason}>Back</Button>
            </div>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-[auto_1fr]">
              <Button className="h-12 w-full text-base sm:order-2 sm:h-10 sm:text-sm" disabled={model.busy || !model.canApprove} onClick={() => void model.approve()}>
                <Check aria-hidden className="size-4" />Yes, do it
              </Button>
              <Button variant="ghost" className="sm:order-1 sm:h-10" disabled={model.busy} onClick={model.chooseReason}>Not now</Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function TimelineCard({ suggestion }: { suggestion: PrismAiEventSuggestion }) {
  const settledWell = suggestion.outcome === "arrived";
  return (
    <section aria-label={suggestion.label} className={cx("grid gap-3 rounded-lg border bg-card p-4", settledWell ? "border-success/30" : "border-border")}>
      <div className="flex items-start gap-3">
        <span aria-hidden className={cx("grid size-9 shrink-0 place-items-center rounded-lg", settledWell ? "bg-success-soft text-success" : "bg-muted text-muted-foreground")}>
          {settledWell ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
        </span>
        <div className="min-w-0">
          <h3 className="font-heading text-base font-semibold text-foreground">{suggestion.label}</h3>
          <p className="text-xs text-muted-foreground">{isSettled(suggestion) ? "Done" : "In progress"}</p>
        </div>
      </div>
      <ol className="grid gap-2">
        {eventDayTimeline(suggestion).map((entry, index) => (
          <li key={index} className="grid grid-cols-[3.5rem_0.75rem_1fr] items-start gap-2 text-sm">
            <span className="text-xs tabular-nums text-muted-foreground">{entry.at ? formatPortalTime(entry.at) : ""}</span>
            <span aria-hidden className={cx("mt-1.5 size-2 rounded-full", DOT[entry.tone])} />
            <span className="text-foreground">{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function EventDaySuggestionCards({ eventId, audience }: { eventId: string; audience: EventDayAudience }) {
  const params = { eventId, audience };
  const { data } = useResource(eventDaySuggestions, params);
  const invalidate = useInvalidate();
  const items = data?.items ?? [];
  if (items.length === 0) return null;
  const refresh = () => void invalidate(eventDaySuggestions, params);
  return (
    <div className="grid gap-3" data-testid="event-day-suggestions">
      {items.map((suggestion) => suggestion.status === "pending"
        ? <PendingCard key={suggestion.id} suggestion={suggestion} audience={audience} onDecided={refresh} />
        : <TimelineCard key={suggestion.id} suggestion={suggestion} />)}
    </div>
  );
}
