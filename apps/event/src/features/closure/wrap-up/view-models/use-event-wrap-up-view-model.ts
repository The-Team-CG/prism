"use client";

import { useCallback, useEffect, useState } from "react";
import type { PrismEventWrapUp, StartEventWrapUpInput, UpdateEventWrapUpInput } from "@prism/types";
import { wrapUpRepository } from "../data/wrap-up-repository";
import { wrapUpProgress, wrapUpReminderState } from "../model/wrap-up-rules";
import { errorText } from "@prism/ui/error-text";

export function useEventWrapUpViewModel(eventId: string) {
  const [record, setRecord] = useState<PrismEventWrapUp | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setBusy(true); setError(null);
    try { setRecord(await wrapUpRepository.get(eventId)); } catch (caught) { setError(errorText(caught, "Try again in a moment.")); } finally { setBusy(false); }
  }, [eventId]);
  useEffect(() => { void load(); }, [load]);
  const [actionError, setActionError] = useState<string | null>(null);
  async function run(action: () => Promise<PrismEventWrapUp>, fallback: string) {
    setBusy(true);
    setActionError(null);
    try { setRecord(await action()); } catch (caught) { setActionError(errorText(caught, fallback)); } finally { setBusy(false); }
  }
  const start = (input: StartEventWrapUpInput) => run(() => wrapUpRepository.start(eventId, input), "Couldn't start the wrap-up. Try again.");
  const update = (input: UpdateEventWrapUpInput) => run(() => wrapUpRepository.update(eventId, input), "Couldn't save the wrap-up. Try again.");
  return { record, busy, error, actionError, start, update, reload: load, progress: wrapUpProgress(record), reminder: wrapUpReminderState(record) };
}
