import { parseContract, askPrismChatSchema } from "@prism/types";
import type { AskPrismAssistant } from "@prism/ui/prism-assistant";
import { guestRoutesApi } from "@/lib/prism-api";

export function askAsGuest(accessCode: string): AskPrismAssistant {
  return (input, signal) => guestRoutesApi.portalChat.askAsGuest({ params: { accessCode }, body: parseContract(askPrismChatSchema, input, "Question") }, { signal });
}
