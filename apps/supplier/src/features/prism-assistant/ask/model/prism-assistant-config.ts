import type { PrismAssistantConfig } from "@prism/ui/prism-assistant";
import { portalHref } from "@prism/ui/portal-path";

export const SUPPLIER_ASSISTANT: PrismAssistantConfig = {
  description: "Questions about your quotes, bookings and how working with PMCM works, answered from your portal.",
  starters: ["Which quotes are due soon?", "What do I still need to do for my bookings?", "How do ingress and egress times work?"],
  placeholder: "Ask about your quotes, bookings or how PMCM works",
  contact: { label: "Message PMCM", href: portalHref("/dashboard/messages") },
};
