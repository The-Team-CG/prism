import type { CreateFileRequirementInput, PrismFileRequirementItem, PrismFileRequirementsMatrix, ReviewRequirementFileInput, UpdateFileRequirementInput } from "@prism/types";
import { eventApi, pmcmApi } from "@/lib/prism-api";

export const fileRequirementsMatrixRepository = {
  load(eventId: string): Promise<PrismFileRequirementsMatrix> {
    return eventApi.events.fileRequirements(eventId);
  },
  create(eventId: string, input: CreateFileRequirementInput): Promise<PrismFileRequirementItem> {
    return eventApi.events.createFileRequirement(eventId, input);
  },
  update(eventId: string, key: string, input: UpdateFileRequirementInput): Promise<PrismFileRequirementItem> {
    return eventApi.events.updateFileRequirement(eventId, key, input);
  },
  review(eventId: string, key: string, input: ReviewRequirementFileInput): Promise<PrismFileRequirementItem> {
    return eventApi.events.reviewRequirementFile(eventId, key, input);
  },
  remove(eventId: string, key: string) {
    return pmcmApi.fileRequests.remove({ params: { eventId, key } });
  },
  remind(eventId: string, key: string) {
    return pmcmApi.fileRequests.remind({ params: { eventId, key } });
  },
};
