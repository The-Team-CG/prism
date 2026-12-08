"use client";

import { createContext, useContext, useRef, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Circle, Clock, Info } from "lucide-react";
import { createLibrary, defineComponent, Renderer } from "@openuidev/react-lang";
import { PRISM_CHAT_ROOT, prismChatPartSchemas, prismChatRootSchema, type PrismChatPart, type PrismChatSuggestion } from "@prism/types";
import { useInvalidate } from "@prism/portal-query";
import { formatPortalTime } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { Checkbox } from "@prism/ui/components/checkbox";
import { cx } from "@/features/pmcm-kit";
import { coordinatorSuggestionDecisionRepository, suggestionDecisionRepository } from "@/features/command-inbox/decide-suggestion/data/suggestion-decision-repository";
import { NotNowMenu } from "@/features/command-inbox/decide-suggestion/views/not-now-menu";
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

  if (!suggestion.pending || answer) return <DecidedSuggestion label={suggestion.label} answer={answer} />;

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
      <SuggestionAnswers model={model} onChoose={(value) => { choice.current = value; }} />
    </section>
  );
}

const DECIDED_WORDS = { yes: "Done. P.R.I.S.M did it with your OK.", not_now: "Okay, not now." } as const;

function DecidedSuggestion({ label, answer }: { label: string; answer: "yes" | "not_now" | null }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
      <CheckCircle2 aria-hidden className={cx("size-4 shrink-0", answer === "yes" && "text-success")} />
      <span><span className="font-semibold text-foreground">{label}.</span> {answer ? DECIDED_WORDS[answer] : "P.R.I.S.M suggested this earlier, and it has already been dealt with."}</span>
    </div>
  );
}

function SuggestionAnswers({ model, onChoose }: { model: ReturnType<typeof useSuggestionDecisionViewModel>; onChoose: (value: "yes" | "not_now") => void }) {
  if (model.decided) return <Button onClick={() => void model.retry()} disabled={model.busy}>Try again</Button>;
  return (
    <div className="flex flex-wrap gap-2">
      <Button disabled={model.busy || !model.canApprove} onClick={() => { onChoose("yes"); void model.approve(); }}><Check aria-hidden className="size-4" />Yes, do it</Button>
      <NotNowMenu variant="ghost" disabled={model.busy} onDecline={(reason) => { onChoose("not_now"); void model.decline(reason); }} />
    </div>
  );
}

type ChatParts = { eventId: string; audience: PrismChatAudience; onAsk: (question: string) => void; canAsk: boolean };

const ChatPartsContext = createContext<ChatParts | null>(null);

function useChatParts() {
  const parts = useContext(ChatPartsContext);
  if (!parts) throw new Error("P.R.I.S.M chat parts render only inside PrismChatAnswer");
  return parts;
}

type Props<K extends PrismChatPart["name"]> = Extract<PrismChatPart, { name: K }>["props"];

function RecordsPart({ props }: { props: Props<"Records"> }) {
  return (
    <section className="rounded-2xl border border-border bg-card">
      <h4 className="border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">{props.title}</h4>
      <ul className="divide-y divide-border">
        {props.rows.map((row) => (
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
}

function ProgressPart({ props }: { props: Props<"Progress"> }) {
  const percent = props.total ? Math.min(100, Math.round((props.done / props.total) * 100)) : 0;
  const amount = props.unit === "peso" ? `${pesos(props.done)} of ${pesos(props.total)}` : `${props.done} of ${props.total}`;
  return (
    <div className="grid gap-1.5 rounded-2xl border border-border bg-card p-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{props.label}</span>
        <span className="font-semibold tabular-nums text-foreground">{amount}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function SuggestionPart({ props }: { props: Props<"Suggestion"> }) {
  const { eventId, audience } = useChatParts();
  return <SuggestionCard suggestion={props.suggestion} eventId={eventId} audience={audience} />;
}

function FollowUpsPart({ props }: { props: Props<"FollowUps"> }) {
  const { onAsk, canAsk } = useChatParts();
  return (
    <div className="flex flex-wrap gap-2">
      {props.options.map((option) => (
        <button key={option} type="button" disabled={!canAsk} onClick={() => onAsk(option)} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50">
          {option}
        </button>
      ))}
    </div>
  );
}

const Text = defineComponent({ name: "Text", description: "Answer text.", props: prismChatPartSchemas.Text, component: ({ props }) => <p className="whitespace-pre-line text-sm text-foreground">{props.text}</p> });
const Alert = defineComponent({
  name: "Alert",
  description: "Something that needs attention now.",
  props: prismChatPartSchemas.Alert,
  component: ({ props }) => (
    <p className={cx("flex items-start gap-2 rounded-xl p-3 text-sm", props.tone === "urgent" ? "bg-danger-soft text-danger" : "bg-attention-soft text-attention")}>
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />{props.text}
    </p>
  ),
});
const Limit = defineComponent({
  name: "Limit",
  description: "Why P.R.I.S.M could not answer.",
  props: prismChatPartSchemas.Limit,
  component: ({ props }) => (
    <p className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
      <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />{props.text}
    </p>
  ),
});
const Records = defineComponent({ name: "Records", description: "Rows from the event records.", props: prismChatPartSchemas.Records, component: RecordsPart });
const Progress = defineComponent({ name: "Progress", description: "A count or amount out of a total.", props: prismChatPartSchemas.Progress, component: ProgressPart });
const Checklist = defineComponent({
  name: "Checklist",
  description: "Next steps.",
  props: prismChatPartSchemas.Checklist,
  component: ({ props }) => (
    <section className="grid gap-1.5">
      <h4 className="text-xs font-semibold text-muted-foreground">{props.title}</h4>
      <ul className="grid gap-1.5">
        {props.items.map((item) => <li key={item} className="flex items-start gap-2 text-sm text-foreground"><Circle aria-hidden className="mt-1 size-3 shrink-0 text-muted-foreground" />{item}</li>)}
      </ul>
    </section>
  ),
});
const Suggestion = defineComponent({ name: "Suggestion", description: "A suggestion waiting for a yes or no.", props: prismChatPartSchemas.Suggestion, component: SuggestionPart });
const FollowUps = defineComponent({ name: "FollowUps", description: "Follow-up questions.", props: prismChatPartSchemas.FollowUps, component: FollowUpsPart });

const Answer = defineComponent({
  name: PRISM_CHAT_ROOT,
  description: "The whole answer.",
  props: prismChatRootSchema([Text.ref, Alert.ref, Limit.ref, Records.ref, Progress.ref, Checklist.ref, Suggestion.ref, FollowUps.ref]),
  component: ({ props, renderNode }) => <div className="grid gap-3">{renderNode(props.blocks)}</div>,
});

const prismChatLibrary = createLibrary({ components: [Answer, Text, Alert, Limit, Records, Progress, Checklist, Suggestion, FollowUps], root: PRISM_CHAT_ROOT });

export function PrismChatAnswer({ program, streaming, ...parts }: ChatParts & { program: string; streaming: boolean }) {
  return (
    <ChatPartsContext.Provider value={parts}>
      <div aria-busy={streaming}>
        <Renderer response={program} library={prismChatLibrary} isStreaming={streaming} />
      </div>
    </ChatPartsContext.Provider>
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
