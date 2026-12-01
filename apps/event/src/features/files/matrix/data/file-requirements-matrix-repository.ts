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
  /** PMCM approves or rejects a file sent for a request; Library's review queue and preview both come through here. */
  review(eventId: string, key: string, input: ReviewRequirementFileInput): Promise<PrismFileRequirementItem> {
    return eventApi.events.reviewRequirementFile(eventId, key, input);
  },
  /** Takes back a file PMCM asked for; files already sent stay on the event. */
  remove(eventId: string, key: string) {
    return pmcmApi.fileRequests.remove({ params: { eventId, key } });
  },
  /** Reminds whoever has not sent the file yet, at most once a day each. */
  remind(eventId: string, key: string) {
    return pmcmApi.fileRequests.remind({ params: { eventId, key } });
  },
};
