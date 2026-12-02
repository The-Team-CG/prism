import { z } from "zod";
import { PRISM_LIFECYCLE_STAGES } from "../lifecycle.js";

/**
 * Where one step of the event's current stage stands. `todo`: PMCM acts now. `late`: overdue or critical. `waiting`:
 * on the client or a supplier, PMCM can only nudge. `later`: not possible until an earlier step is done.
 */
export const stageChecklistStatusSchema = z.enum(["done", "todo", "late", "waiting", "later"]);
export type PrismStageChecklistStatus = z.infer<typeof stageChecklistStatusSchema>;

/** One step that finishes the event's current lifecycle stage, opening the workspace tab that owns it. */
export const stageChecklistItemSchema = z.object({
  key: z.string(),
  label: z.string(),
  detail: z.string(),
  status: stageChecklistStatusSchema,
  targetTab: z.string(),
});
export type PrismStageChecklistItem = z.infer<typeof stageChecklistItemSchema>;

/** When the event passed each lifecycle gate, for the stage track; null until it has. */
export const stageTrackDatesSchema = z.object({
  acceptedAt: z.string().nullable(),
  proposalApprovedAt: z.string().nullable(),
  conformeSignedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
});
export type PrismStageTrackDates = z.infer<typeof stageTrackDatesSchema>;

/** The event's lifecycle stage, the steps that finish it in the order the work happens, and when each gate passed. */
export const eventStageChecklistSchema = z.object({
  eventId: z.string(),
  lifecycleStage: z.enum(PRISM_LIFECYCLE_STAGES),
  checklist: z.array(stageChecklistItemSchema),
  track: stageTrackDatesSchema,
});
export type PrismEventStageChecklist = z.infer<typeof eventStageChecklistSchema>;
