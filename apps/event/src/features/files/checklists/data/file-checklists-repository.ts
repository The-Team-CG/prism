import type { ApplyFileRequirementTemplateInput, UpsertFileRequirementTemplateInput } from "@prism/types";
import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

export const fileChecklists = defineResource({
  name: "files.checklists",
  fetch: () => eventApi.events.listFileRequirementTemplates(),
});

export const fileChecklistsRepository = {
  save: (input: UpsertFileRequirementTemplateInput) => eventApi.events.upsertFileRequirementTemplate(input),
  apply: (eventId: string, input: ApplyFileRequirementTemplateInput) => eventApi.events.applyFileRequirementTemplate(eventId, input),
};
