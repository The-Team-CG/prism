import { z } from "zod";

const draftLineSchema = z.object({ category: z.string(), description: z.string(), quantity: z.number(), unitAmount: z.number().int() });

export const proposalDraftSourceSchema = z.object({
  versionNumber: z.number().int().positive(),
  title: z.string(),
  summary: z.string(),
  budgetAmount: z.number().int(),
  notes: z.string(),
  lines: z.array(draftLineSchema),
  optionB: z.object({ costEstimateId: z.string(), totalAmount: z.number().int(), lines: z.array(draftLineSchema) }).nullable(),
  packageOverrideReason: z.string().nullable(),
});
export type PrismProposalDraftSource = z.infer<typeof proposalDraftSourceSchema>;

export const proposalDraftSourceResponseSchema = z.object({ draft: proposalDraftSourceSchema.nullable() });
export type PrismProposalDraftSourceResponse = z.infer<typeof proposalDraftSourceResponseSchema>;
