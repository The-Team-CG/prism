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

const proposalPackageItemSchema = z.object({ description: z.string(), quantity: z.number() });
const proposalPackageCategorySchema = z.object({ category: z.string(), subtotal: z.number(), items: z.array(proposalPackageItemSchema) });
export const proposalPackageSchema = z.object({ total: z.number(), categories: z.array(proposalPackageCategorySchema) });
export const proposalDeciderSchema = z.object({ name: z.string(), isYou: z.boolean() });
export type PrismProposalPackage = z.infer<typeof proposalPackageSchema>;
export type PrismProposalPackageCategory = PrismProposalPackage["categories"][number];
export type PrismProposalPackageItem = PrismProposalPackageCategory["items"][number];
export type PrismProposalDecider = z.infer<typeof proposalDeciderSchema>;

export const issuedProposalSummarySchema = z.object({
  id: z.string(),
  eventId: z.string(),
  versionNumber: z.number().int().positive(),
  title: z.string(),
  summary: z.string(),
  totalAmount: z.number().int(),
  alternativeTotalAmount: z.number().int().nullable(),
  revisionNote: z.string(),
  issuedAt: z.string(),
  clientStatus: z.enum(["pending", "approved", "revision_requested"]),
  decider: proposalDeciderSchema,
  packages: z.array(proposalPackageSchema),
  pdfObjectId: z.string().nullable(),
});
export type PrismIssuedProposalSummary = z.infer<typeof issuedProposalSummarySchema>;

export const eventProposalResponseSchema = z.object({ proposal: issuedProposalSummarySchema.nullable() });
export type PrismEventProposalResponse = z.infer<typeof eventProposalResponseSchema>;
