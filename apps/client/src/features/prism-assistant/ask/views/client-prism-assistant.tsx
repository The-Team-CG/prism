"use client";

import type { ReactNode } from "react";
import { PrismAssistant, PrismAssistantLauncher } from "@prism/ui/prism-assistant";
import { askAsClient, askAsVisitor } from "../data/prism-assistant-repository";
import { CLIENT_ASSISTANT, VISITOR_ASSISTANT } from "../model/prism-assistant-config";

export function ClientPrismAssistant({ children }: { children: ReactNode }) {
  return <PrismAssistant ask={askAsClient} config={CLIENT_ASSISTANT}>{children}</PrismAssistant>;
}

export function VisitorPrismAssistant({ children }: { children: ReactNode }) {
  return (
    <PrismAssistant ask={askAsVisitor} config={VISITOR_ASSISTANT}>
      {children}
      <PrismAssistantLauncher />
    </PrismAssistant>
  );
}
