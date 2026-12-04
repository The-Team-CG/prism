import { PRISM_CHAT_LIMITS, type PrismChatAnswer, type PrismChatBlock } from "@prism/types";

export type PrismChatAudience = "pmcm" | "coordinator";

export type PrismChatTurn = {
  id: number;
  question: string;
  answer: PrismChatAnswer | null;
  failed: string | null;
};

export const PRISM_CHAT_STARTERS = {
  planning: ["What still needs doing for this event?", "Which suppliers haven't sent a quote?", "How are the client's payments going?"],
  onsite: ["Who isn't here yet?", "What's overdue right now?", "How many guests have checked in?"],
} as const;

function blockText(block: PrismChatBlock): string {
  switch (block.kind) {
    case "text":
    case "alert":
    case "limit":
      return block.text;
    case "checklist":
      return `${block.title}: ${block.items.join("; ")}`;
    case "records":
      return `${block.title}: ${block.rows.map((row) => row.title).join(", ")}`;
    case "progress":
      return `${block.label}: ${block.done} of ${block.total}`;
    case "action":
      return `Suggested: ${block.suggestion.label}`;
    case "choices":
      return "";
  }
}

export function answerSummary(answer: PrismChatAnswer): string {
  return answer.blocks.map(blockText).filter(Boolean).join("\n").slice(0, PRISM_CHAT_LIMITS.answerChars);
}

export function chatHistory(turns: readonly PrismChatTurn[]) {
  return turns
    .flatMap((turn) => {
      const answer = turn.answer ? answerSummary(turn.answer) : "";
      return answer ? [{ question: turn.question, answer }] : [];
    })
    .slice(-PRISM_CHAT_LIMITS.historyTurns);
}
