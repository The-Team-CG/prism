import { z } from "zod";
import { nonEmptyStringSchema, optionalTrimmedStringSchema } from "./common.js";

export const scopeChangeCategorySchema = z.enum(["program", "venue", "guest_count", "styling", "supplier", "schedule", "other"]);
export type ScopeChangeCategory = z.infer<typeof scopeChangeCategorySchema>;

export const submitScopeChangeRequestSchema = z.object({
  title: nonEmptyStringSchema,
  description: nonEmptyStringSchema,
  category: scopeChangeCategorySchema,
});
export type SubmitScopeChangeRequestInput = z.infer<typeof submitScopeChangeRequestSchema>;

export const scopeChangeImpactSchema = z.object({
  billing: z.boolean(),
  supplier: z.boolean(),
  coordinator: z.boolean(),
  floorplan: z.boolean(),
});
export type ScopeChangeImpactInput = z.infer<typeof scopeChangeImpactSchema>;

export const reviewScopeChangeRequestSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("start_review") }),
  z.object({
    decision: z.literal("approve"),
    impacts: scopeChangeImpactSchema,
    impactReviewAcknowledged: z.literal(true, { message: "Confirm the billing, supplier, coordinator, and floorplan impact review before approving this scope change" }),
    freezeExceptionId: optionalTrimmedStringSchema,
    addendumId: optionalTrimmedStringSchema,
    clientResponse: optionalTrimmedStringSchema,
  }),
  z.object({
    decision: z.literal("reject"),
    decisionReason: nonEmptyStringSchema,
    clientResponse: optionalTrimmedStringSchema,
  }),
]);
export type ReviewScopeChangeRequestInput = z.infer<typeof reviewScopeChangeRequestSchema>;

export const riskLevelSchema = z.enum(["low", "medium", "high", "critical"]);
export type RiskLevel = z.infer<typeof riskLevelSchema>;

export const recordEventRiskAssessmentSchema = z.object({
  level: riskLevelSchema,
  summary: nonEmptyStringSchema,
  mitigations: optionalTrimmedStringSchema,
  expectedRevision: z.number().int().min(0),
  reason: optionalTrimmedStringSchema,
});
export type RecordEventRiskAssessmentInput = z.infer<typeof recordEventRiskAssessmentSchema>;
