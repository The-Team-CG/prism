import { z } from "zod";

/** PMCM asks a supplier for a revised quote: what should change, and the day it is due. */
export const askQuoteRevisionSchema = z.object({
  note: z.string().trim().min(1, "Say what should change").max(1000),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a due date"),
});
export type AskQuoteRevisionInput = z.infer<typeof askQuoteRevisionSchema>;

/** One version of a supplier's quote: the first one, or an update. `askedNote` is what PMCM asked for, when it asked. */
export const supplierQuoteVersionSchema = z.object({
  versionNumber: z.number().int().positive(),
  amount: z.number().int(),
  inclusions: z.array(z.string()),
  paymentTerms: z.string(),
  notes: z.string(),
  askedNote: z.string().nullable(),
  /** PMCM only: whether this version fell outside the category's acceptable range. Suppliers never receive it. */
  outsideAcceptableRange: z.boolean().optional(),
  createdAt: z.string(),
});
export type PrismSupplierQuoteVersion = z.infer<typeof supplierQuoteVersionSchema>;

export const supplierQuoteVersionsResponseSchema = z.object({ versions: z.array(supplierQuoteVersionSchema) });
