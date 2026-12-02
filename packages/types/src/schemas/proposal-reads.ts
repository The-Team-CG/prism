import { z } from "zod";

/**
 * UAT 4.6: what PMCM's next proposal version starts from, the latest issued version's estimate and wording, so a
 * revision edits it instead of rebuilding it. PMCM only; unit amounts are included because PMCM edits them.
 */
const draftLineSchema = z.object({ category: z.string(), description: z.string(), quantity: z.number(), unitAmount: z.number().int() });

export const proposalDraftSourceSchema = z.object({
  versionNumber: z.number().int().positive(),
  title: z.string(),
  summary: z.string(),
  budgetAmount: z.number().int(),
  notes: z.string(),
  lines: z.array(draftLineSchema),
  /** Option B's saved estimate, reused as is by the next version unless PMCM removes it; its lines are for the preview. */
  optionB: z.object({ costEstimateId: z.string(), totalAmount: z.number().int(), lines: z.array(draftLineSchema) }).nullable(),
  packageOverrideReason: z.string().nullable(),
});
export type PrismProposalDraftSource = z.infer<typeof proposalDraftSourceSchema>;

/** Null before the first version is issued. */
export const proposalDraftSourceResponseSchema = z.object({ draft: proposalDraftSourceSchema.nullable() });
export type PrismProposalDraftSourceResponse = z.infer<typeof proposalDraftSourceResponseSchema>;
