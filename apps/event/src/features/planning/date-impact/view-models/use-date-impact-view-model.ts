"use client";

import { useCallback, useMemo, useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { toast } from "@prism/ui/components/sonner";
import { eventPlan } from "../../event-plan/data/event-plan-repository";
import { dateImpact, dateImpactRepository, type DateImpactKey } from "../data/date-impact-repository";
import { submitSyncPlan } from "../use-cases/sync-plan";
import { errorText } from "@prism/ui/error-text";

export type DateImpactViewModel = ReturnType<typeof useDateImpactViewModel>;

export function useDateImpactViewModel(eventId: string) {
  const [draftDate, setDraftDate] = useState("");
  const [checkedDate, setCheckedDate] = useState<string | null>(null);
  const key = useMemo<DateImpactKey>(() => ({ eventId, newDate: checkedDate }), [eventId, checkedDate]);
  const impact = useResource(dateImpact, key);
  const invalidate = useInvalidate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncPlan = useCallback(async () => {
    if (!impact.data) return false;
    setBusy(true);
    setError(null);
    try {
      await submitSyncPlan(dateImpactRepository, impact.data);
      await Promise.all([invalidate(dateImpact), invalidate(eventPlan)]);
      toast.success("The plan now follows the event date");
      return true;
    } catch (cause) {
      setError(errorText(cause, "Could not move the plan. Try again."));
      await invalidate(dateImpact);
      return false;
    } finally {
      setBusy(false);
    }
  }, [impact.data, invalidate]);

  return {
    status: impact.status,
    loadError: impact.status === "error" ? errorText(impact.error, "Couldn't work out what the date change affects. Try again.") : null,
    impact: impact.data ?? null,
    draftDate,
    setDraftDate,
    checkedDate,
    check: () => { setError(null); setCheckedDate(draftDate.trim() === "" ? null : draftDate); },
    reset: () => { setError(null); setDraftDate(""); setCheckedDate(null); },
    busy,
    error,
    syncPlan,
  };
}
