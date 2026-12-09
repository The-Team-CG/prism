import { PRISM_CHAT_LIMITS, type PrismChatAnswer } from "@prism/types";

export type PrismChatAudience = "pmcm" | "coordinator";

export type PrismChatTurn = {
  id: number;
  question: string;
  program: string | null;
  answer: PrismChatAnswer | null;
  failed: string | null;
};

export const PRISM_CHAT_STARTERS = {
  planning: ["What still needs doing for this event?", "Which suppliers haven't sent a quote?", "How are the client's payments going?"],
  onsite: ["Who isn't here yet?", "What's overdue right now?", "How many guests have checked in?"],
} as const;

export function chatHistory(turns: readonly PrismChatTurn[]) {
  return turns
    .flatMap((turn) => (turn.answer?.summary ? [{ question: turn.question, answer: turn.answer.summary.slice(0, PRISM_CHAT_LIMITS.answerChars) }] : []))
    .slice(-PRISM_CHAT_LIMITS.historyTurns);
}
