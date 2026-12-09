"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PrismAssistant } from "@prism/ui/prism-assistant";
import { guestSessionStorage } from "@/features/guest-shared/guest-session-storage";
import { askAsGuest } from "../data/prism-assistant-repository";
import { GUEST_ASSISTANT } from "../model/prism-assistant-config";

export function GuestPrismAssistant({ children }: { children: ReactNode }) {
  const [accessCode, setAccessCode] = useState<string | null>(null);
  useEffect(() => {
    setAccessCode(guestSessionStorage.read()?.guestAccessCode ?? null);
  }, []);
  const ask = useMemo(() => (accessCode ? askAsGuest(accessCode) : null), [accessCode]);
  if (!ask) return children;
  return <PrismAssistant ask={ask} config={GUEST_ASSISTANT}>{children}</PrismAssistant>;
}
