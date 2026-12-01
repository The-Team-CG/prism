import type { ApplyFileRequirementTemplateInput, UpsertFileRequirementTemplateInput } from "@prism/types";
import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

/** PMCM's file checklists, one per kind of event. */
export const fileChecklists = defineResource({
  name: "files.checklists",
  fetch: () => eventApi.events.listFileRequirementTemplates(),
});

export const fileChecklistsRepository = {
  save: (input: UpsertFileRequirementTemplateInput) => eventApi.events.upsertFileRequirementTemplate(input),
  /** Adds a checklist's files to an event: its own kind's checklist unless PMCM picks another. */
  apply: (eventId: string, input: ApplyFileRequirementTemplateInput) => eventApi.events.applyFileRequirementTemplate(eventId, input),
};
