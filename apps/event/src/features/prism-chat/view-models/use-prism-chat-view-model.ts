"use client";

import { useEffect, useRef, useState } from "react";
import { PRISM_CHAT_LIMITS } from "@prism/types";
import { prismChatRepositories, type PrismChatRepository } from "../data/prism-chat-repository";
import { chatHistory, type PrismChatAudience, type PrismChatTurn } from "../model/prism-chat";
import { errorText } from "@prism/ui/error-text";

const NO_ANSWER = "P.R.I.S.M didn't answer. Try again.";
const STOPPED = "You stopped this answer.";

export function usePrismChatViewModel({ eventId, audience, repository = prismChatRepositories[audience] }: { eventId: string; audience: PrismChatAudience; repository?: PrismChatRepository }) {
  const [turns, setTurns] = useState<PrismChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [questionsLeft, setQuestionsLeft] = useState<number | null>(null);
  const nextId = useRef(1);
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    setTurns([]);
    setQuestionsLeft(null);
    return () => running.current?.abort();
  }, [eventId]);

  const update = (id: number, change: Partial<PrismChatTurn>) => setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, ...change } : turn)));

  const ask = async (text: string) => {
    const question = text.trim().slice(0, PRISM_CHAT_LIMITS.questionChars);
    if (question.length < 3 || busy) return;
    const id = nextId.current++;
    const history = chatHistory(turns);
    const abort = new AbortController();
    running.current = abort;
    setTurns((current) => [...current, { id, question, program: null, answer: null, failed: null }]);
    setDraft("");
    setBusy(true);
    let answered = false;
    try {
      for await (const event of repository.ask(eventId, { question, history }, abort.signal)) {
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
