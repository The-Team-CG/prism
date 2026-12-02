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

/**
 * UAT 5.1–5.2: the conforme. PMCM prepares it from the approved proposal and signs it as approver; the client signs it,
 * which completes it and opens the full event workspace.
 */
export const conformeRoutes = {
  /** What PMCM's next version would be built from, with the notes and approver details it starts with. */
  draft: defineRoute({
    method: "GET", path: "inquiries/:inquiryId/conforme-draft", roles: ["pmcm"],
    response: conformeDraftResponseSchema,
  }),
  /** Builds and signs the next version; an unsigned version before it is superseded. */
  prepare: defineRoute({
    method: "POST", path: "inquiries/:inquiryId/conforme-executions", roles: ["pmcm"],
    body: prepareConformeSchema,
    response: conformeExecutionSchema,
    status: 201,
  }),
  /** The approval PMCM last signed with, to prefill the next conforme or addendum they sign. */
  myApproval: defineRoute({
    method: "GET", path: "conforme/my-approval", roles: ["pmcm"],
    response: z.object({ approval: savedApprovalSchema.nullable() }),
  }),
  latest: defineRoute({
    method: "GET", path: "inquiries/:inquiryId/conforme-executions/latest", roles: ["pmcm"],
    response: conformeExecutionSchema,
  }),
  /** The client's conformes waiting for their signature, or their signed one. */
  current: defineRoute({
    method: "GET", path: "client/conforme-execution", roles: ["client"],
    response: conformeExecutionsResponseSchema,
  }),
  /** One event's conforme: the newest version PMCM sent, waiting or signed; null before PMCM sends one. */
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
