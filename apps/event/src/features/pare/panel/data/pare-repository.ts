import type { PAREApprovalRecord, PrismAiSuggestionDecision } from "@prism/types";
import { eventApi, pmcmApi } from "@/lib/prism-api";

export type PareCommands = {
  approve(approvalRecordId: string): Promise<PrismAiSuggestionDecision>;
  listPending(): Promise<PAREApprovalRecord[]>;
  decline(approvalRecordId: string): Promise<PrismAiSuggestionDecision>;
};

const pareCommands = {
  approve: (suggestionId: string) => pmcmApi.aiSuggestions.approve({ params: { suggestionId }, body: { skippedSteps: [] } }),
  listPending: () => eventApi.pare.pending(),
  decline: (suggestionId: string) => pmcmApi.aiSuggestions.decline({ params: { suggestionId }, body: {} }),
} satisfies PareCommands;

export function createPareRepository(commands: PareCommands = pareCommands) {
  return commands;
}

export type PareRepository = ReturnType<typeof createPareRepository>;
