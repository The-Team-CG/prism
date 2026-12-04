"use client";

import { AlertTriangle, Check, CheckCircle2 } from "lucide-react";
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

const DOT: Record<TimelineTone, string> = { prism: "bg-primary", person: "bg-border-strong", done: "bg-success", warning: "bg-attention" };
const EVENT_DAY_REASONS = DECLINE_REASON_LABELS.filter(({ reason }) => reason !== "wrong_supplier");

function PendingCard({ suggestion, audience, onDecided }: { suggestion: PrismAiEventSuggestion; audience: EventDayAudience; onDecided: () => void }) {
  const model = useSuggestionDecisionViewModel({
    suggestionId: suggestion.id,
    steps: suggestion.steps.map((step) => ({ ...step, message: null })),
    onDecided,
    repository: audience === "pmcm" ? suggestionDecisionRepository : coordinatorSuggestionDecisionRepository,
  });
  return (
    <section aria-label={suggestion.label} className="grid gap-3 rounded-2xl border border-danger/35 bg-card p-4 shadow-[0_0_0_3px_var(--color-danger-soft)]">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger-soft text-danger"><AlertTriangle className="size-4" /></span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{suggestion.label}</h3>
          <p className="text-xs text-muted-foreground">{suggestion.why}{suggestion.decideBy ? ` Please decide by ${formatPortalTime(suggestion.decideBy)}.` : ""}</p>
        </div>
      </div>
      <p className="text-xs font-semibold text-muted-foreground">P.R.I.S.M suggests</p>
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
      <p className="text-xs text-muted-foreground">P.R.I.S.M checks again 15 minutes after you say yes and tells you.</p>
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
        <div className="grid gap-1.5">
          <Button className="h-12 w-full text-base" disabled={model.busy || !model.canApprove} onClick={() => void model.approve()}>
            <Check aria-hidden className="size-4" />Yes, do it
          </Button>
          <Button variant="ghost" size="sm" disabled={model.busy} onClick={model.chooseReason}>Not now</Button>
        </div>
      )}
    </section>
  );
}

function TimelineCard({ suggestion }: { suggestion: PrismAiEventSuggestion }) {
  const settledWell = suggestion.outcome === "arrived";
  return (
    <section aria-label={suggestion.label} className={cx("grid gap-3 rounded-2xl border bg-card p-4", settledWell ? "border-success/30" : "border-border")}>
      <div className="flex items-start gap-3">
        <span aria-hidden className={cx("grid size-9 shrink-0 place-items-center rounded-lg", settledWell ? "bg-success-soft text-success" : "bg-muted text-muted-foreground")}>
          {settledWell ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{suggestion.label}</h3>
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
