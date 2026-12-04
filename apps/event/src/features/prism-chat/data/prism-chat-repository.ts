import { parseContract, askPrismChatSchema, type AskPrismChatInput, type PrismChatAnswer } from "@prism/types";
import { coordinatorApi, pmcmApi } from "@/lib/prism-api";
import type { PrismChatAudience } from "../model/prism-chat";

export type PrismChatRepository = {
  ask(eventId: string, input: AskPrismChatInput): Promise<PrismChatAnswer>;
};

function repositoryFor(routes: typeof pmcmApi.prismChat | typeof coordinatorApi.prismChat): PrismChatRepository {
  return {
    ask: (eventId, input) => routes.ask({ params: { eventId }, body: parseContract(askPrismChatSchema, input, "Question") }),
  };
}

export const prismChatRepositories: Record<PrismChatAudience, PrismChatRepository> = {
  pmcm: repositoryFor(pmcmApi.prismChat),
  coordinator: repositoryFor(coordinatorApi.prismChat),
};
