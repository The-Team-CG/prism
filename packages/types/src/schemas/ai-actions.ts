import { z } from "zod";
import type { PrismUserRole } from "../event-ops/core.js";

export const AI_CHANGE_TYPES = ["standard", "normal", "emergency"] as const;
export const aiChangeTypeSchema = z.enum(AI_CHANGE_TYPES);
export type AiChangeType = z.infer<typeof aiChangeTypeSchema>;

const recordIdSchema = z.string().trim().min(1).max(120);

export const aiActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("request_supplier_quote"),
    eventId: recordIdSchema,
    categoryId: recordIdSchema,
    supplierId: recordIdSchema,
    supplierName: z.string().trim().min(1).max(200),
  }).strict(),
]);
export type AiAction = z.infer<typeof aiActionSchema>;
export type AiActionKind = AiAction["kind"];

export type AiActionCatalogEntry = {
  changeType: AiChangeType;
  ownerRole: PrismUserRole;
  dailyCap: number;
};

export const AI_ACTION_CATALOG: Record<AiActionKind, AiActionCatalogEntry> = {
  request_supplier_quote: { changeType: "normal", ownerRole: "pmcm-admin", dailyCap: 10 },
};

export const AI_SUGGESTION_MAX_STEPS = 5;
export const aiProposedActionsSchema = z.array(aiActionSchema).max(AI_SUGGESTION_MAX_STEPS);

export function aiActionLabel(action: AiAction): string {
  switch (action.kind) {
    case "request_supplier_quote":
      return `Ask ${action.supplierName} for a quote`;
  }
}

export const AI_DECLINE_REASONS = ["already_handled", "wrong_supplier", "not_needed", "other"] as const;
export const aiDeclineReasonSchema = z.enum(AI_DECLINE_REASONS);
export type AiDeclineReason = z.infer<typeof aiDeclineReasonSchema>;

export const approveAiSuggestionSchema = z.object({
  skippedSteps: z.array(z.number().int().min(0).max(AI_SUGGESTION_MAX_STEPS - 1)).max(AI_SUGGESTION_MAX_STEPS).default([]),
}).strict();
export type ApproveAiSuggestionInput = z.input<typeof approveAiSuggestionSchema>;

export const declineAiSuggestionSchema = z.object({
  reason: aiDeclineReasonSchema.optional(),
  note: z.string().trim().max(500).optional(),
}).strict();
export type DeclineAiSuggestionInput = z.infer<typeof declineAiSuggestionSchema>;

export const AI_ACTION_RUN_STATUSES = ["pending", "running", "done", "failed", "skipped"] as const;
export const aiActionRunStatusSchema = z.enum(AI_ACTION_RUN_STATUSES);
export type AiActionRunStatus = z.infer<typeof aiActionRunStatusSchema>;

export const aiActionRunSchema = z.object({
  step: z.number().int().min(0),
  kind: z.string(),
  label: z.string(),
  status: aiActionRunStatusSchema,
  error: z.string().nullable(),
  finishedAt: z.string().nullable(),
});
export type PrismAiActionRun = z.infer<typeof aiActionRunSchema>;

export const aiSuggestionDecisionSchema = z.object({
  id: z.string(),
  status: z.enum(["approved", "rejected"]),
  runs: z.array(aiActionRunSchema),
});
export type PrismAiSuggestionDecision = z.infer<typeof aiSuggestionDecisionSchema>;

export type PrismAiSuggestionMessage = {
  recipient: string;
  channels: string;
  text: string;
};

export type PrismAiSuggestionStep = {
  step: number;
  label: string;
  message: PrismAiSuggestionMessage | null;
};

export type PrismAiSuggestionCard = {
  why: string;
  decideBy: string | null;
  steps: PrismAiSuggestionStep[];
};
