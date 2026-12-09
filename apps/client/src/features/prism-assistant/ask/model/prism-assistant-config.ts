import type { PrismAssistantConfig } from "@prism/ui/prism-assistant";
import { portalHref } from "@prism/ui/portal-path";

export const CLIENT_ASSISTANT: PrismAssistantConfig = {
  description: "Questions about your events, payments and how PMCM works, answered from your portal.",
  starters: ["What do I need to do next?", "When is my next payment due?", "How does the floor plan work?"],
  placeholder: "Ask about your event or how PMCM works",
  contact: { label: "Message PMCM", href: portalHref("/dashboard/messages") },
};

export const VISITOR_ASSISTANT: PrismAssistantConfig = {
  description: "Questions about PMCM and how planning an event with PMCM works.",
  starters: ["What does PMCM do?", "How does planning an event with PMCM work?", "What should I put in my inquiry?"],
  placeholder: "Ask about PMCM or planning your event",
  contact: { label: "Send an inquiry", href: portalHref("/inquiry") },
};
