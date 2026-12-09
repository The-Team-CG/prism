"use client";

import { createContext, useContext } from "react";
import { AlertTriangle, ArrowRight, Circle, Clock, MessageSquare } from "lucide-react";
import { createLibrary, defineComponent, Renderer } from "@openuidev/react-lang";
import { PRISM_CHAT_ROOT, portalChatPartSchemas, prismChatRootSchema, type PortalChatPart } from "@prism/types";
import { cn } from "../utils";

export type PrismAssistantContact = { label: string; href: string } | { note: string };

type AnswerContext = { contact: PrismAssistantContact; onAsk: (question: string) => void; canAsk: boolean };

const AnswerParts = createContext<AnswerContext | null>(null);

function useAnswerParts() {
  const parts = useContext(AnswerParts);
  if (!parts) throw new Error("P.R.I.S.M answer parts render only inside PrismAssistantAnswer");
  return parts;
}

type Props<K extends PortalChatPart["name"]> = Extract<PortalChatPart, { name: K }>["props"];

function RecordsPart({ props }: { props: Props<"Records"> }) {
  return (
    <section className="rounded-2xl border border-border bg-card">
      <h4 className="border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">{props.title}</h4>
      <ul className="divide-y divide-border">
        {props.rows.map((row) => (
          <li key={row.id} className="flex items-start gap-2.5 px-3 py-2">
            <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", row.flagged ? "bg-attention" : "bg-border-strong")} />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">{row.title}</span>
              <span className="block text-xs text-muted-foreground">{row.detail}{row.flagged ? " · needs your attention" : ""}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ContactPart({ props }: { props: Props<"Contact"> }) {
  const { contact } = useAnswerParts();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-3">
      <MessageSquare aria-hidden className="size-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-sm text-foreground">{props.reason}{"note" in contact ? ` ${contact.note}` : ""}</p>
      {"href" in contact ? (
        <a href={contact.href} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
          {contact.label}<ArrowRight aria-hidden className="size-3.5" />
        </a>
      ) : null}
    </div>
  );
}

function FollowUpsPart({ props }: { props: Props<"FollowUps"> }) {
  const { onAsk, canAsk } = useAnswerParts();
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

const Text = defineComponent({ name: "Text", description: "Answer text.", props: portalChatPartSchemas.Text, component: ({ props }) => <p className="whitespace-pre-line text-sm text-foreground">{props.text}</p> });
const Alert = defineComponent({
  name: "Alert",
  description: "Something that needs attention soon.",
  props: portalChatPartSchemas.Alert,
  component: ({ props }) => (
    <p className={cn("flex items-start gap-2 rounded-xl p-3 text-sm", props.tone === "urgent" ? "bg-danger-soft text-danger" : "bg-attention-soft text-attention")}>
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />{props.text}
    </p>
  ),
});
const Limit = defineComponent({
  name: "Limit",
  description: "Why P.R.I.S.M could not answer.",
  props: portalChatPartSchemas.Limit,
  component: ({ props }) => (
    <p className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
      <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />{props.text}
    </p>
  ),
});
const Records = defineComponent({ name: "Records", description: "Rows from the person's own records.", props: portalChatPartSchemas.Records, component: RecordsPart });
const Checklist = defineComponent({
  name: "Checklist",
  description: "Next steps.",
  props: portalChatPartSchemas.Checklist,
  component: ({ props }) => (
    <section className="grid gap-1.5">
      <h4 className="text-xs font-semibold text-muted-foreground">{props.title}</h4>
      <ul className="grid gap-1.5">
        {props.items.map((item) => <li key={item} className="flex items-start gap-2 text-sm text-foreground"><Circle aria-hidden className="mt-1 size-3 shrink-0 text-muted-foreground" />{item}</li>)}
      </ul>
    </section>
  ),
});
const Contact = defineComponent({ name: "Contact", description: "A way to reach PMCM.", props: portalChatPartSchemas.Contact, component: ContactPart });
const FollowUps = defineComponent({ name: "FollowUps", description: "Follow-up questions.", props: portalChatPartSchemas.FollowUps, component: FollowUpsPart });

const Answer = defineComponent({
  name: PRISM_CHAT_ROOT,
  description: "The whole answer.",
  props: prismChatRootSchema([Text.ref, Alert.ref, Limit.ref, Records.ref, Checklist.ref, Contact.ref, FollowUps.ref]),
  component: ({ props, renderNode }) => <div className="grid gap-3">{renderNode(props.blocks)}</div>,
});

const assistantLibrary = createLibrary({ components: [Answer, Text, Alert, Limit, Records, Checklist, Contact, FollowUps], root: PRISM_CHAT_ROOT });

export function PrismAssistantAnswer({ program, streaming, ...parts }: AnswerContext & { program: string; streaming: boolean }) {
  return (
    <AnswerParts.Provider value={parts}>
      <div aria-busy={streaming}>
        <Renderer response={program} library={assistantLibrary} isStreaming={streaming} />
      </div>
    </AnswerParts.Provider>
  );
}
