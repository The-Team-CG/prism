import { z } from "zod";
import { submitSupplierQuoteSchema } from "../schemas/commercial-inputs.js";
import { quoteRequestFileSchema } from "../schemas/quote-request-files.js";
import { supplierQuoteVersionsResponseSchema } from "../schemas/quote-revisions.js";
import { defineRoute } from "./define-route.js";

const savedQuoteSchema = z.object({ quoteId: z.string().min(1) });

/**
 * A signed-in supplier's own quote requests. Every supplier quotes in the supplier portal; there is no link that works
 * without signing in. The API checks that the request is the caller's.
 */
export const supplierQuoteRequestRoutes = {
  submitQuote: defineRoute({
    method: "POST", path: "supplier/quote-requests/:requestId/quote", roles: ["supplier"],
    body: submitSupplierQuoteSchema, response: savedQuoteSchema, status: 201,
  }),
  /** An update to the supplier's quote: any time before the deadline, and after it only while PMCM's ask is open. */
  reviseQuote: defineRoute({
    method: "PATCH", path: "supplier/quote-requests/:requestId/quote", roles: ["supplier"],
    body: submitSupplierQuoteSchema, response: savedQuoteSchema,
  }),
  /** UAT PRO-4: the files PMCM attached to the request. Each downloads from `supplier/quote-requests/:requestId/files/:fileId`. */
  files: defineRoute({
    method: "GET", path: "supplier/quote-requests/:requestId/files", roles: ["supplier"],
    response: z.object({ files: z.array(quoteRequestFileSchema) }),
  }),
  /** Every version of the supplier's own quote on the request, oldest first. */
  versions: defineRoute({
    method: "GET", path: "supplier/quote-requests/:requestId/versions", roles: ["supplier"],
    response: supplierQuoteVersionsResponseSchema,
  }),
};
