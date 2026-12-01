import { z } from "zod";

/** UAT PRO-4: a file PMCM attached to a quote request. The supplier lists and downloads it in the supplier portal. */
export const quoteRequestFileSchema = z.object({
  id: z.string().min(1),
  fileName: z.string(),
  contentType: z.string(),
  byteSize: z.number().int().nonnegative(),
});
export type PrismQuoteRequestFile = z.infer<typeof quoteRequestFileSchema>;
