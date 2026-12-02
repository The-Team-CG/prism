import { z } from "zod";
import { submitSupplierQuoteSchema } from "../schemas/commercial-inputs.js";
import { quoteRequestFileSchema } from "../schemas/quote-request-files.js";
import { supplierQuoteVersionsResponseSchema } from "../schemas/quote-revisions.js";
import { defineRoute } from "./define-route.js";

const savedQuoteSchema = z.object({ quoteId: z.string().min(1) });

export const supplierQuoteRequestRoutes = {
  submitQuote: defineRoute({
    method: "POST", path: "supplier/quote-requests/:requestId/quote", roles: ["supplier"],
    body: submitSupplierQuoteSchema, response: savedQuoteSchema, status: 201,
  }),
  reviseQuote: defineRoute({
    method: "PATCH", path: "supplier/quote-requests/:requestId/quote", roles: ["supplier"],
    body: submitSupplierQuoteSchema, response: savedQuoteSchema,
  }),
  files: defineRoute({
    method: "GET", path: "supplier/quote-requests/:requestId/files", roles: ["supplier"],
    response: z.object({ files: z.array(quoteRequestFileSchema) }),
  }),
  versions: defineRoute({
    method: "GET", path: "supplier/quote-requests/:requestId/versions", roles: ["supplier"],
    response: supplierQuoteVersionsResponseSchema,
  }),
};
