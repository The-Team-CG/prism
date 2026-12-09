"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Composer } from "@prism/ui/chat";
import { Button } from "@prism/ui/components/button";
import { DetailsPanel } from "@prism/ui/overlay";
import { PRISM_CHAT_STARTERS, type PrismChatAudience } from "../model/prism-chat";
import { usePrismChatViewModel } from "../view-models/use-prism-chat-view-model";
import { PrismChatAnswer, PrismChatNote } from "./prism-chat-parts";

export type PrismChatMoment = keyof typeof PRISM_CHAT_STARTERS;

export function PrismChatPanel({ eventId, audience, moment }: { eventId: string; audience: PrismChatAudience; moment: PrismChatMoment }) {
  const model = usePrismChatViewModel({ eventId, audience });
  const endRef = useRef<HTMLDivElement>(null);
  const lastTurn = model.turns.at(-1);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end", behavior: "smooth" });
  }, [model.turns.length, lastTurn?.program, lastTurn?.failed]);

  return (
    <div className="flex min-h-full flex-1 flex-col gap-5">
      {model.turns.length === 0 ? (
        <div className="grid gap-3">
          <PrismChatNote />
          <div className="flex flex-wrap gap-2">
            {PRISM_CHAT_STARTERS[moment].map((starter) => (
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
                  <PrismChatAnswer program={turn.program} streaming={!turn.answer} eventId={eventId} audience={audience} onAsk={(question) => void model.ask(question)} canAsk={!model.busy} />
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 aria-hidden className="size-4 animate-spin" />Looking at this event&apos;s records…</p>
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
        <Composer draft={model.draft} onDraftChange={model.setDraft} onSend={() => void model.send()} busy={model.busy} onStop={model.stop} placeholder="Ask about this event" enterSends />
      </div>
    </div>
  );
}

export function PrismChatButton({ eventId, eventName, audience, moment }: { eventId: string; eventName: string; audience: PrismChatAudience; moment: PrismChatMoment }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Sparkles aria-hidden className="size-4" />Ask P.R.I.S.M</Button>
      <DetailsPanel icon={Sparkles} open={open} onOpenChange={setOpen} size="lg" title="Ask P.R.I.S.M" description={`Questions about ${eventName}, answered from its records.`}>
        <PrismChatPanel eventId={eventId} audience={audience} moment={moment} />
      </DetailsPanel>
    </>
  );
}
