"use client";

import { useRef, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Circle, Clock, Info } from "lucide-react";
import type { PrismChatBlock, PrismChatSuggestion } from "@prism/types";
import { useInvalidate } from "@prism/portal-query";
import { formatPortalTime } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { Checkbox } from "@prism/ui/components/checkbox";
import { cx } from "@/features/pmcm-kit";
import { coordinatorSuggestionDecisionRepository, suggestionDecisionRepository } from "@/features/command-inbox/decide-suggestion/data/suggestion-decision-repository";
import { DECLINE_REASON_LABELS } from "@/features/command-inbox/decide-suggestion/model/suggestion-decision";
import { useSuggestionDecisionViewModel } from "@/features/command-inbox/decide-suggestion/view-models/use-suggestion-decision-view-model";
import { eventDaySuggestions } from "@/features/live-ops/event-day-suggestions/data/event-day-suggestions-repository";
import type { PrismChatAudience } from "../model/prism-chat";

const pesos = (amount: number) => `₱${Math.round(amount).toLocaleString("en-US")}`;

function SuggestionCard({ suggestion, eventId, audience }: { suggestion: PrismChatSuggestion; eventId: string; audience: PrismChatAudience }) {
  const invalidate = useInvalidate();
  const [answer, setAnswer] = useState<"yes" | "not_now" | null>(null);
  const choice = useRef<"yes" | "not_now">("yes");
  const model = useSuggestionDecisionViewModel({
    suggestionId: suggestion.id,
    steps: suggestion.steps.map((step) => ({ ...step, message: null })),
    onDecided: () => {
      setAnswer(choice.current);
      void invalidate(eventDaySuggestions, { eventId, audience });
    },
    repository: audience === "pmcm" ? suggestionDecisionRepository : coordinatorSuggestionDecisionRepository,
  });

  if (!suggestion.pending || answer) {
    const text = answer === "yes" ? "Done. P.R.I.S.M did it with your OK." : answer === "not_now" ? "Okay, not now." : "P.R.I.S.M suggested this earlier, and it has already been dealt with.";
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
        <CheckCircle2 aria-hidden className={cx("size-4 shrink-0", answer === "yes" ? "text-success" : "")} />
        <span><span className="font-semibold text-foreground">{suggestion.label}.</span> {text}</span>
      </div>
    );
  }

  return (
    <section aria-label={suggestion.label} className="grid gap-3 rounded-2xl border border-primary/25 bg-card p-4 shadow-[0_0_0_3px_var(--color-primary-soft)]">
      <div className="grid gap-0.5">
        <h4 className="text-sm font-semibold text-foreground">Needs your OK: {suggestion.label}</h4>
        <p className="text-xs text-muted-foreground">{suggestion.why}{suggestion.decideBy ? ` Please decide by ${formatPortalTime(suggestion.decideBy)}.` : ""}</p>
      </div>
      <ul className="grid gap-2">
        {model.steps.map((step) => {
          const id = `chat-${suggestion.id}-step-${step.step}`;
          return (
            <li key={step.step} className="flex items-start gap-2.5">
              <Checkbox id={id} checked={!model.skipped.has(step.step)} disabled={model.busy || model.decided} onCheckedChange={() => model.toggleStep(step.step)} className="mt-0.5" />
              <label htmlFor={id} className="text-sm text-foreground">{step.label}</label>
            </li>
          );
        })}
      </ul>
      {model.error ? <p role="alert" className="rounded-lg bg-attention-soft p-3 text-sm text-attention">{model.error}</p> : null}
      {model.decided ? (
        <Button onClick={() => void model.retry()} disabled={model.busy}>Try again</Button>
      ) : model.choosingReason ? (
        <div className="flex flex-wrap gap-2">
          {DECLINE_REASON_LABELS.map(({ reason, label }) => (
            <Button key={reason} variant="outline" size="sm" disabled={model.busy} onClick={() => { choice.current = "not_now"; void model.decline(reason); }}>{label}</Button>
          ))}
          <Button variant="ghost" size="sm" disabled={model.busy} onClick={model.cancelReason}>Back</Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button disabled={model.busy || !model.canApprove} onClick={() => { choice.current = "yes"; void model.approve(); }}><Check aria-hidden className="size-4" />Yes, do it</Button>
          <Button variant="ghost" disabled={model.busy} onClick={model.chooseReason}>Not now</Button>
        </div>
      )}
    </section>
  );
}

export function PrismChatBlocks({ blocks, eventId, audience, onAsk, canAsk }: {
  blocks: PrismChatBlock[];
  eventId: string;
  audience: PrismChatAudience;
  onAsk: (question: string) => void;
  canAsk: boolean;
}) {
  return (
    <div className="grid gap-3">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "text":
            return <p key={index} className="whitespace-pre-line text-sm text-foreground">{block.text}</p>;
          case "alert":
            return (
              <p key={index} className={cx("flex items-start gap-2 rounded-xl p-3 text-sm", block.tone === "urgent" ? "bg-danger-soft text-danger" : "bg-attention-soft text-attention")}>
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />{block.text}
              </p>
            );
          case "limit":
            return (
              <p key={index} className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />{block.text}
              </p>
            );
          case "records":
            return (
              <section key={index} className="rounded-2xl border border-border bg-card">
                <h4 className="border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">{block.title}</h4>
                <ul className="divide-y divide-border">
                  {block.rows.map((row) => (
                    <li key={row.id} className="flex items-start gap-2.5 px-3 py-2">
                      <span aria-hidden className={cx("mt-1.5 size-2 shrink-0 rounded-full", row.flagged ? "bg-danger" : "bg-border-strong")} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-foreground">{row.title}</span>
                        <span className="block text-xs text-muted-foreground">{row.detail}{row.flagged ? " · needs attention" : ""}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          case "progress": {
            const percent = block.total ? Math.min(100, Math.round((block.done / block.total) * 100)) : 0;
            const amount = block.unit === "peso" ? `${pesos(block.done)} of ${pesos(block.total)}` : `${block.done} of ${block.total}`;
            return (
              <div key={index} className="grid gap-1.5 rounded-2xl border border-border bg-card p-3">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">{block.label}</span>
                  <span className="font-semibold tabular-nums text-foreground">{amount}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={block.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                </div>
              </div>
            );
          }
          case "checklist":
            return (
              <section key={index} className="grid gap-1.5">
                <h4 className="text-xs font-semibold text-muted-foreground">{block.title}</h4>
                <ul className="grid gap-1.5">
                  {block.items.map((item) => <li key={item} className="flex items-start gap-2 text-sm text-foreground"><Circle aria-hidden className="mt-1 size-3 shrink-0 text-muted-foreground" />{item}</li>)}
                </ul>
              </section>
            );
          case "action":
            return <SuggestionCard key={block.suggestion.id} suggestion={block.suggestion} eventId={eventId} audience={audience} />;
          case "choices":
            return (
              <div key={index} className="flex flex-wrap gap-2">
                {block.options.map((option) => (
                  <button key={option} type="button" disabled={!canAsk} onClick={() => onAsk(option)} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50">
                    {option}
                  </button>
                ))}
              </div>
            );
        }
      })}
    </div>
  );
}

export function PrismChatNote() {
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      P.R.I.S.M answers from this event&apos;s records and asks before doing anything. Your questions aren&apos;t saved.
    </p>
  );
}
