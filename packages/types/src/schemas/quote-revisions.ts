import { z } from "zod";

export const askQuoteRevisionSchema = z.object({
  note: z.string().trim().min(1, "Say what should change").max(1000),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a due date"),
});
export type AskQuoteRevisionInput = z.infer<typeof askQuoteRevisionSchema>;

export const supplierQuoteVersionSchema = z.object({
  versionNumber: z.number().int().positive(),
  amount: z.number().int(),
  inclusions: z.array(z.string()),
  paymentTerms: z.string(),
  notes: z.string(),
  askedNote: z.string().nullable(),
  outsideAcceptableRange: z.boolean().optional(),
  createdAt: z.string(),
});
export type PrismSupplierQuoteVersion = z.infer<typeof supplierQuoteVersionSchema>;

export const supplierQuoteVersionsResponseSchema = z.object({ versions: z.array(supplierQuoteVersionSchema) });
