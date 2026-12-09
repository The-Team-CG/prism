import { parseContract, askPrismChatSchema, type AskPrismChatInput, type PrismChatStreamEvent } from "@prism/types";
import { coordinatorApi, pmcmApi } from "@/lib/prism-api";
import type { PrismChatAudience } from "../model/prism-chat";

export type PrismChatRepository = {
  ask(eventId: string, input: AskPrismChatInput, signal?: AbortSignal): AsyncIterable<PrismChatStreamEvent>;
};

function repositoryFor(routes: typeof pmcmApi.prismChat | typeof coordinatorApi.prismChat): PrismChatRepository {
  return {
    ask: (eventId, input, signal) => routes.ask({ params: { eventId }, body: parseContract(askPrismChatSchema, input, "Question") }, { signal }),
  };
}

export const prismChatRepositories: Record<PrismChatAudience, PrismChatRepository> = {
  pmcm: repositoryFor(pmcmApi.prismChat),
  coordinator: repositoryFor(coordinatorApi.prismChat),
};
