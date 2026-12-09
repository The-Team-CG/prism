import { parseContract, askPrismChatSchema } from "@prism/types";
import type { AskPrismAssistant } from "@prism/ui/prism-assistant";
import { supplierRoutesApi } from "@/lib/prism-api";

export const askAsSupplier: AskPrismAssistant = (input, signal) =>
  supplierRoutesApi.portalChat.askAsSupplier({ body: parseContract(askPrismChatSchema, input, "Question") }, { signal });
