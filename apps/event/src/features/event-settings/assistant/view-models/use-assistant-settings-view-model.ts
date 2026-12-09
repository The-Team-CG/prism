"use client";

import { useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import type { UpdateAiAutonomyInput } from "@prism/types";
import { assistantSettings, updateAssistantSettings } from "../data/assistant-settings-repository";
import { errorText } from "@prism/ui/error-text";

export function useAssistantSettingsViewModel({ update = updateAssistantSettings }: { update?: typeof updateAssistantSettings } = {}) {
  const { data, status } = useResource(assistantSettings, "signed-in");
  const invalidate = useInvalidate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (input: UpdateAiAutonomyInput) => {
    setSaving(true);
    setError(null);
    try {
      await update(input);
      await invalidate(assistantSettings, "signed-in");
    } catch (cause) {
      setError(errorText(cause, "That setting didn't save. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const jobs = data?.jobs ?? [];
  return {
    loading: status === "pending",
    saving,
    error,
    standardChanges: data?.standardChanges ?? false,
    pausedEventIds: new Set(data?.pausedEventIds ?? []),
    doesItForYou: jobs.filter((job) => job.changeType === "standard"),
    asksFirst: jobs.filter((job) => job.changeType !== "standard"),
    setStandardChanges: (value: boolean) => save({ standardChanges: value }),
    setAskFirst: (kind: string, value: boolean) => save({ askFirst: { kind, value } }),
    setEventPaused: (eventId: string, paused: boolean) => save({ pausedEvent: { eventId, paused } }),
  };
}
