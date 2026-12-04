"use client";

import { Check, Clock3, Sparkles } from "lucide-react";
import type { PrismAiSuggestionStep, PrismCommandInboxItem } from "@prism/types";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { DetailsPanel } from "@prism/ui/overlay";
import { Button } from "@prism/ui/components/button";
import { Checkbox } from "@prism/ui/components/checkbox";
import { DECLINE_REASON_LABELS, suggestionIdOf } from "../model/suggestion-decision";
import { useSuggestionDecisionViewModel } from "../view-models/use-suggestion-decision-view-model";

function SuggestionStep({ step, checked, disabled, onToggle }: { step: PrismAiSuggestionStep; checked: boolean; disabled: boolean; onToggle: () => void }) {
  const id = `suggestion-step-${step.step}`;
  return (
    <li className="grid gap-2">
      <div className="flex items-start gap-3">
        <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={onToggle} className="mt-0.5" />
        <label htmlFor={id} className="text-sm text-foreground">{step.label}</label>
      </div>
      {step.message ? (
        <figure className="ml-7 grid gap-1 rounded-lg border border-border bg-background px-3 py-2.5">
          <figcaption className="text-xs text-muted-foreground">{step.message.recipient} gets this by {step.message.channels.toLowerCase()}:</figcaption>
          <blockquote className="text-sm leading-6 text-foreground">{step.message.text}</blockquote>
        </figure>
      ) : null}
    </li>
  );
}

function SuggestionBody({ item, model }: { item: PrismCommandInboxItem; model: ReturnType<typeof useSuggestionDecisionViewModel> }) {
  const suggestion = item.suggestion;
  if (!suggestion) return null;
  return (
    <div className="grid gap-5">
      {suggestion.decideBy ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-attention">
          <Clock3 aria-hidden className="size-4" />Please decide by {formatPortalDateTime(suggestion.decideBy)}
        </p>
      ) : null}
      {suggestion.why ? (
        <section className="grid gap-1.5">
          <h3 className="text-xs font-semibold text-muted-foreground">Why P.R.I.S.M suggests this</h3>
          <p className="text-sm leading-6 text-foreground">{suggestion.why}</p>
        </section>
      ) : null}
      <section className="grid gap-2.5">
        <h3 className="text-xs font-semibold text-muted-foreground">What happens if you say yes</h3>
        <ul className="grid gap-3">
          {model.steps.map((step) => (
            <SuggestionStep key={step.step} step={step} checked={!model.skipped.has(step.step)} disabled={model.busy || model.decided} onToggle={() => model.toggleStep(step.step)} />
          ))}
        </ul>
        {model.decided ? null : <p className="text-xs text-muted-foreground">Untick anything you don&apos;t want.</p>}
      </section>
      {model.error ? <p role="alert" className="rounded-lg bg-attention-soft p-3 text-sm text-attention">{model.error}</p> : null}
    </div>
  );
}

export function SuggestionFooter({ model, onClose }: { model: ReturnType<typeof useSuggestionDecisionViewModel>; onClose: () => void }) {
  if (model.decided) {
    return (
      <>
        <Button variant="outline" onClick={onClose}>I&apos;ll do it by hand</Button>
        <Button onClick={() => void model.retry()} disabled={model.busy}>Try again</Button>
      </>
    );
  }
  if (model.choosingReason) {
    return (
      <>
        <p className="w-full text-sm font-semibold text-foreground">Why not now?</p>
        {DECLINE_REASON_LABELS.map(({ reason, label }) => (
          <Button key={reason} variant="outline" size="sm" disabled={model.busy} onClick={() => void model.decline(reason)}>{label}</Button>
        ))}
        <Button variant="ghost" size="sm" disabled={model.busy} onClick={model.cancelReason}>Back</Button>
      </>
    );
  }
  return (
    <>
      <Button variant="outline" disabled={model.busy} onClick={model.chooseReason}>Not now</Button>
      <Button className="flex-1" disabled={model.busy || !model.canApprove} onClick={() => void model.approve()}>
        <Check aria-hidden className="size-4" />Yes, do it
      </Button>
    </>
  );
}

export function SuggestionPanel({ item, onClose, onDecided }: { item: PrismCommandInboxItem; onClose: () => void; onDecided: () => void }) {
  const model = useSuggestionDecisionViewModel({ suggestionId: suggestionIdOf(item), steps: item.suggestion?.steps ?? [], onDecided });
  const close = () => {
    if (model.decided) onDecided();
    onClose();
  };
  return (
    <DetailsPanel
      open
      onOpenChange={(open) => { if (!open) close(); }}
      icon={Sparkles}
      iconTone="primary"
      title={item.label}
      description={[item.eventName, item.clientName].filter(Boolean).join(" · ") || undefined}
      footer={<SuggestionFooter model={model} onClose={close} />}
    >
      <SuggestionBody item={item} model={model} />
    </DetailsPanel>
  );
}
