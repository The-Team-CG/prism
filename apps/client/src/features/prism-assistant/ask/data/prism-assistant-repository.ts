import { parseContract, askPrismChatSchema } from "@prism/types";
import type { AskPrismAssistant } from "@prism/ui/prism-assistant";
import { clientRoutesApi, visitorRoutesApi } from "@/lib/prism-api";

export const askAsClient: AskPrismAssistant = (input, signal) =>
  clientRoutesApi.portalChat.askAsClient({ body: parseContract(askPrismChatSchema, input, "Question") }, { signal });

export const askAsVisitor: AskPrismAssistant = (input, signal) =>
  visitorRoutesApi.portalChat.askAsVisitor({ body: parseContract(askPrismChatSchema, input, "Question") }, { signal });
