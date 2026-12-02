import { z } from "zod";
import { PRISM_LIFECYCLE_STAGES } from "../lifecycle.js";

export const stageChecklistStatusSchema = z.enum(["done", "todo", "late", "waiting", "later"]);
export type PrismStageChecklistStatus = z.infer<typeof stageChecklistStatusSchema>;

export const stageChecklistItemSchema = z.object({
  key: z.string(),
  label: z.string(),
  detail: z.string(),
  status: stageChecklistStatusSchema,
  targetTab: z.string(),
});
export type PrismStageChecklistItem = z.infer<typeof stageChecklistItemSchema>;

export const stageTrackDatesSchema = z.object({
  acceptedAt: z.string().nullable(),
  proposalApprovedAt: z.string().nullable(),
  conformeSignedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
});
export type PrismStageTrackDates = z.infer<typeof stageTrackDatesSchema>;

export const eventStageChecklistSchema = z.object({
  eventId: z.string(),
  lifecycleStage: z.enum(PRISM_LIFECYCLE_STAGES),
  checklist: z.array(stageChecklistItemSchema),
  track: stageTrackDatesSchema,
});
export type PrismEventStageChecklist = z.infer<typeof eventStageChecklistSchema>;
