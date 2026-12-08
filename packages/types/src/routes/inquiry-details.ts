import { z } from "zod";
import { correctInquiryDetailSchema, inquiryDetailChangeSchema } from "../schemas/inquiry-details.js";
import { defineRoute } from "./define-route.js";

export const inquiryDetailRoutes = {
  correct: defineRoute({
    method: "PATCH", path: "inquiries/:inquiryId/details", roles: ["pmcm"],
    body: correctInquiryDetailSchema,
    response: inquiryDetailChangeSchema,
  }),
  history: defineRoute({
    method: "GET", path: "inquiries/:inquiryId/detail-changes", roles: ["pmcm"],
    response: z.array(inquiryDetailChangeSchema),
  }),
};
