"use client";

import { useEffect, useRef, useState } from "react";
import { PRISM_CHAT_LIMITS } from "@prism/types";
import { prismChatRepositories, type PrismChatRepository } from "../data/prism-chat-repository";
import { chatHistory, type PrismChatAudience, type PrismChatTurn } from "../model/prism-chat";
import { errorText } from "@prism/ui/error-text";

export function usePrismChatViewModel({ eventId, audience, repository = prismChatRepositories[audience] }: { eventId: string; audience: PrismChatAudience; repository?: PrismChatRepository }) {
  const [turns, setTurns] = useState<PrismChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [questionsLeft, setQuestionsLeft] = useState<number | null>(null);
  const nextId = useRef(1);

  useEffect(() => {
    setTurns([]);
    setQuestionsLeft(null);
  }, [eventId]);

  const ask = async (text: string) => {
    const question = text.trim().slice(0, PRISM_CHAT_LIMITS.questionChars);
    if (question.length < 3 || busy) return;
    const id = nextId.current++;
    const history = chatHistory(turns);
    setTurns((current) => [...current, { id, question, answer: null, failed: null }]);
    setDraft("");
    setBusy(true);
    try {
      const answer = await repository.ask(eventId, { question, history });
      setQuestionsLeft(answer.questionsLeft);
      setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, answer } : turn)));
    } catch (cause) {
      const failed = errorText(cause, "P.R.I.S.M didn't answer. Try again.");
      setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, failed } : turn)));
    } finally {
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
  };
}
