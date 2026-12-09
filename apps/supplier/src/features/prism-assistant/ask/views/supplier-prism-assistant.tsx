"use client";

import type { ReactNode } from "react";
import { PrismAssistant } from "@prism/ui/prism-assistant";
import { askAsSupplier } from "../data/prism-assistant-repository";
import { SUPPLIER_ASSISTANT } from "../model/prism-assistant-config";

export function SupplierPrismAssistant({ children }: { children: ReactNode }) {
  return <PrismAssistant ask={askAsSupplier} config={SUPPLIER_ASSISTANT}>{children}</PrismAssistant>;
}
