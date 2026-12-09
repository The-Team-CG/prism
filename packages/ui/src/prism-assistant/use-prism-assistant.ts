"use client";

import { useEffect, useRef, useState } from "react";
import { PRISM_CHAT_LIMITS, type AskPrismChatInput, type PortalChatAnswer, type PortalChatStreamEvent } from "@prism/types";
import { errorText } from "../error-text";

export type AskPrismAssistant = (input: AskPrismChatInput, signal: AbortSignal) => AsyncIterable<PortalChatStreamEvent>;

export type PrismAssistantTurn = {
  id: number;
  question: string;
  program: string | null;
  answer: PortalChatAnswer | null;
  failed: string | null;
};

const NO_ANSWER = "P.R.I.S.M didn't answer. Try again.";
const STOPPED = "You stopped this answer.";

export function assistantHistory(turns: readonly PrismAssistantTurn[]) {
  return turns
    .flatMap((turn) => (turn.answer?.summary ? [{ question: turn.question, answer: turn.answer.summary.slice(0, PRISM_CHAT_LIMITS.answerChars) }] : []))
    .slice(-PRISM_CHAT_LIMITS.historyTurns);
}

export function usePrismAssistant(askAssistant: AskPrismAssistant) {
  const [turns, setTurns] = useState<PrismAssistantTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [questionsLeft, setQuestionsLeft] = useState<number | null>(null);
  const nextId = useRef(1);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  const update = (id: number, change: Partial<PrismAssistantTurn>) => setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, ...change } : turn)));

  const ask = async (text: string) => {
    const question = text.trim().slice(0, PRISM_CHAT_LIMITS.questionChars);
    if (question.length < 3 || busy) return;
    const id = nextId.current++;
    const history = assistantHistory(turns);
    const abort = new AbortController();
    running.current = abort;
    setTurns((current) => [...current, { id, question, program: null, answer: null, failed: null }]);
    setDraft("");
    setBusy(true);
    let answered = false;
    try {
      for await (const event of askAssistant({ question, history }, abort.signal)) {
        if (event.type === "preview") {
          update(id, { program: event.program });
          continue;
        }
        answered = true;
        setQuestionsLeft(event.answer.questionsLeft);
        update(id, { program: event.answer.program, answer: event.answer });
      }
      if (!answered) update(id, { program: null, failed: abort.signal.aborted ? STOPPED : NO_ANSWER });
    } catch (cause) {
      update(id, { program: null, failed: abort.signal.aborted ? STOPPED : errorText(cause, NO_ANSWER) });
    } finally {
      if (running.current === abort) running.current = null;
      setBusy(false);
    }
  };

  return {
    turns,
    draft,
    busy,
    questionsLeft,
    setDraft: (value: string) => setDraft(value.slice(0, PRISM_CHAT_LIMITS.questionChars)),
    ask,
    send: () => ask(draft),
    stop: () => running.current?.abort(),
  };
}
