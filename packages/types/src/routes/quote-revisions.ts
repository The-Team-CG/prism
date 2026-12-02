import { z } from "zod";
import { askQuoteRevisionSchema, supplierQuoteVersionsResponseSchema } from "../schemas/quote-revisions.js";
import { defineRoute } from "./define-route.js";

/** PMCM asking a supplier for a revised quote, and every version a quote went through. */
export const quoteRevisionRoutes = {
  /** One ask at a time per request: the supplier answers it once, before its due date. */
  ask: defineRoute({
    method: "POST", path: "events/:eventId/quotes/:quoteId/revision-request", roles: ["pmcm"],
    body: askQuoteRevisionSchema,
    response: z.object({ requestId: z.string().min(1), revisionDueAt: z.string() }),
  }),
  versions: defineRoute({
    method: "GET", path: "events/:eventId/quotes/:quoteId/versions", roles: ["pmcm"],
    response: supplierQuoteVersionsResponseSchema,
  }),
};
