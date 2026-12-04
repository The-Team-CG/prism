import { defineResource } from "@prism/portal-query";
import type { UpdateAiAutonomyInput } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export const assistantSettings = defineResource({
  name: "event-settings.assistant",
  staleMs: 30_000,
  fetch: (_scope: "signed-in", signal: AbortSignal) => pmcmApi.aiAutonomy.get(undefined, { signal }),
});

export function updateAssistantSettings(input: UpdateAiAutonomyInput) {
  return pmcmApi.aiAutonomy.update({ body: input });
}
