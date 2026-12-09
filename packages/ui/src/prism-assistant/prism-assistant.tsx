"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Info, Loader2, Sparkles } from "lucide-react";
import { Composer } from "../chat/composer";
import { Button } from "../components/ui/button";
import { DetailsPanel } from "../overlay/details-panel";
import { cn } from "../utils";
import { PrismAssistantAnswer, type PrismAssistantContact } from "./assistant-answer";
import { usePrismAssistant, type AskPrismAssistant } from "./use-prism-assistant";

export type PrismAssistantConfig = {
  description: string;
  starters: readonly string[];
  placeholder: string;
  contact: PrismAssistantContact;
};

const LABEL = "Ask P.R.I.S.M";
const AssistantContext = createContext<{ open: boolean; setOpen: (open: boolean) => void } | null>(null);

export function PrismAssistant({ ask, config, children }: { ask: AskPrismAssistant; config: PrismAssistantConfig; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <AssistantContext.Provider value={{ open, setOpen }}>
      {children}
      <DetailsPanel icon={Sparkles} open={open} onOpenChange={setOpen} size="lg" title={LABEL} description={config.description}>
        <PrismAssistantChat ask={ask} config={config} />
      </DetailsPanel>
    </AssistantContext.Provider>
  );
}

export function PrismAssistantControl() {
  const assistant = useContext(AssistantContext);
  if (!assistant) return null;
  return (
    <Button type="button" variant="ghost" size="sm" aria-label={LABEL} aria-haspopup="dialog" aria-expanded={assistant.open} onClick={() => assistant.setOpen(true)}>
      <Sparkles aria-hidden="true" />
      <span className="hidden sm:inline">{LABEL}</span>
    </Button>
  );
}

export function PrismAssistantLauncher({ className }: { className?: string }) {
  const assistant = useContext(AssistantContext);
  if (!assistant || assistant.open) return null;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => assistant.setOpen(true)}
      className={cn("fixed right-4 bottom-4 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[0_12px_32px_-12px_rgba(23,18,22,.55)] hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:right-6 sm:bottom-6", className)}
    >
      <Sparkles aria-hidden className="size-4" />{LABEL}
    </button>
  );
}

function PrismAssistantChat({ ask, config }: { ask: AskPrismAssistant; config: PrismAssistantConfig }) {
  const model = usePrismAssistant(ask);
  const endRef = useRef<HTMLDivElement>(null);
  const lastTurn = model.turns[model.turns.length - 1];

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end", behavior: "smooth" });
  }, [model.turns.length, lastTurn?.program, lastTurn?.failed]);

  return (
    <div className="flex min-h-full flex-1 flex-col gap-5">
      {model.turns.length === 0 ? (
        <div className="grid gap-3">
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            P.R.I.S.M answers from PMCM&apos;s guide and what this portal already shows you. It can&apos;t change anything, and your questions aren&apos;t saved.
          </p>
          <div className="flex flex-wrap gap-2">
            {config.starters.map((starter) => (
              <button key={starter} type="button" disabled={model.busy} onClick={() => void model.ask(starter)} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50">
                {starter}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <ol className="grid gap-5" aria-live="polite">
        {model.turns.map((turn) => (
          <li key={turn.id} className="grid gap-3">
            <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-primary-foreground">{turn.question}</p>
            <div className="flex items-start gap-2.5">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Sparkles className="size-3.5" /></span>
              <div className="min-w-0 flex-1">
                {turn.failed ? (
                  <p role="alert" className="rounded-xl bg-attention-soft p-3 text-sm text-attention">{turn.failed}</p>
                ) : turn.program ? (
                  <PrismAssistantAnswer program={turn.program} streaming={!turn.answer} contact={config.contact} onAsk={(question) => void model.ask(question)} canAsk={!model.busy} />
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 aria-hidden className="size-4 animate-spin" />Looking that up…</p>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div ref={endRef} />
      <div className="sticky bottom-0 -mx-5 -mb-4 mt-auto max-sm:-mx-4">
        {model.questionsLeft !== null && model.questionsLeft <= 5 ? (
          <p className="bg-card px-4 pt-2 text-2xs text-muted-foreground">{model.questionsLeft} questions left this hour</p>
        ) : null}
        <Composer draft={model.draft} onDraftChange={model.setDraft} onSend={() => void model.send()} busy={model.busy} onStop={model.stop} placeholder={config.placeholder} enterSends />
      </div>
    </div>
  );
}
