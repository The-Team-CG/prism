import { z } from "zod";
import {
  savedApprovalSchema,
  conformeDraftResponseSchema,
  conformeExecutionSchema,
  conformeExecutionsResponseSchema,
  prepareConformeSchema,
} from "../schemas/conforme-document.js";
import { signConformeExecutionSchema } from "../schemas/conforme-signing.js";
import { defineRoute } from "./define-route.js";

export const conformeRoutes = {
  draft: defineRoute({
    method: "GET", path: "inquiries/:inquiryId/conforme-draft", roles: ["pmcm"],
    response: conformeDraftResponseSchema,
  }),
  prepare: defineRoute({
    method: "POST", path: "inquiries/:inquiryId/conforme-executions", roles: ["pmcm"],
    body: prepareConformeSchema,
    response: conformeExecutionSchema,
    status: 201,
  }),
  myApproval: defineRoute({
    method: "GET", path: "conforme/my-approval", roles: ["pmcm"],
    response: z.object({ approval: savedApprovalSchema.nullable() }),
  }),
  latest: defineRoute({
    method: "GET", path: "inquiries/:inquiryId/conforme-executions/latest", roles: ["pmcm"],
    response: conformeExecutionSchema,
  }),
  current: defineRoute({
    method: "GET", path: "client/conforme-execution", roles: ["client"],
    response: conformeExecutionsResponseSchema,
  }),
  forEvent: defineRoute({
    method: "GET", path: "client/events/:eventId/conforme-execution", roles: ["client"],
    response: z.object({ execution: conformeExecutionSchema.nullable() }),
  }),
  sign: defineRoute({
    method: "POST", path: "client/conforme-execution/sign", roles: ["client"],
    body: signConformeExecutionSchema,
    response: conformeExecutionSchema,
  }),
};
