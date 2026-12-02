import { z } from "zod";

export const quoteRequestFileSchema = z.object({
  id: z.string().min(1),
  fileName: z.string(),
  contentType: z.string(),
  byteSize: z.number().int().nonnegative(),
});
export type PrismQuoteRequestFile = z.infer<typeof quoteRequestFileSchema>;
