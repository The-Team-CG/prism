import type { PrismAssistantConfig } from "@prism/ui/prism-assistant";

export const GUEST_ASSISTANT: PrismAssistantConfig = {
  description: "Questions about this event, its programme and your pass.",
  starters: ["What's on the programme?", "Where and when is the event?", "How do I check in?"],
  placeholder: "Ask about the event",
  contact: { note: "The event staff at the registration desk can help." },
};
