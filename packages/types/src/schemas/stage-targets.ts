import { z } from "zod";
import { SUPPLIER_RESPONSE_WINDOW_HOURS } from "./supplier-follow-ups.js";

export const STAGE_TARGET_STAGES = ["inquiry_reply", "floor_plan_reply", "supplier_quote"] as const;
export const stageTargetStageSchema = z.enum(STAGE_TARGET_STAGES);
export type StageTargetStage = z.infer<typeof stageTargetStageSchema>;

export const STAGE_TARGET_HOURS: Record<StageTargetStage, number> = {
  inquiry_reply: 24,
  floor_plan_reply: 48,
  supplier_quote: SUPPLIER_RESPONSE_WINDOW_HOURS,
};

export const STAGE_TARGET_LABELS: Record<StageTargetStage, string> = {
  inquiry_reply: "Inquiries answered",
  floor_plan_reply: "Client layouts answered",
  supplier_quote: "Supplier quotes received",
};

export const INQUIRY_REPLY_SUGGESTION_KEY_PREFIX = "stage-target:inquiry-reply:";

const HOUR_MS = 60 * 60 * 1000;

export function stageTargetDueAt(stage: StageTargetStage, startedAt: Date): Date {
  return new Date(startedAt.getTime() + STAGE_TARGET_HOURS[stage] * HOUR_MS);
}

export type StageTargetResult = "met" | "missed" | "open";

export function stageTargetResult(stage: StageTargetStage, startedAt: Date, finishedAt: Date | null, now: Date): StageTargetResult {
  const dueAt = stageTargetDueAt(stage, startedAt);
  if (finishedAt) return finishedAt <= dueAt ? "met" : "missed";
  return now > dueAt ? "missed" : "open";
}

export const stageTargetCountSchema = z.object({
  stage: stageTargetStageSchema,
  label: z.string(),
  hours: z.number().int(),
  met: z.number().int(),
  missed: z.number().int(),
});
export type PrismStageTargetCount = z.infer<typeof stageTargetCountSchema>;
