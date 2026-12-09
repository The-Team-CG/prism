"use client";

import { useCallback, useState } from "react";
import type { EndOfDayRecapSendResult } from "@prism/types";
import { endOfDayRecapRepository } from "../data/end-of-day-recap-repository";
import { errorText } from "@prism/ui/error-text";

export function endOfDayRecapOutcome(result: EndOfDayRecapSendResult): string {
  if (result.status === "no_activity") return "Nothing has been recorded today yet, so there is no recap to send.";
  return `Sent to ${result.recipient}: ${result.actions} ${result.actions === 1 ? "update" : "updates"} so far today. It arrives in a minute or so.`;
}

export function useEndOfDayRecapViewModel() {
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sendNow = useCallback(async () => {
    setSending(true);
    setError(null);
    setOutcome(null);
    try {
      setOutcome(endOfDayRecapOutcome(await endOfDayRecapRepository.sendNow()));
    } catch (cause) {
      setError(errorText(cause, "Could not send the recap."));
    } finally {
      setSending(false);
    }
  }, []);

  return { sending, outcome, error, sendNow };
}
