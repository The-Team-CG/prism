import {
  addendumConformeExecutionSchema,
  postEventAddendaResponseSchema,
  postEventAddendumSchema,
  prepareAddendumSchema,
  signAddendumSchema,
} from "../schemas/conforme-document.js";
import { defineRoute } from "./define-route.js";

/** UAT CON-3: an addendum's conforme. PMCM signs it when sending it to the client; the client's signature completes it. */
export const addendumConformeRoutes = {
  prepare: defineRoute({
    method: "POST", path: "events/:eventId/addenda/:addendumId/conforme-execution", roles: ["pmcm"],
    body: prepareAddendumSchema,
    response: addendumConformeExecutionSchema,
    status: 201,
  }),
  sign: defineRoute({
    method: "POST", path: "events/:eventId/addenda/:addendumId/conforme-execution/sign", roles: ["client"],
    body: signAddendumSchema,
    response: addendumConformeExecutionSchema,
  }),
};

/**
 * UAT CON-4: the post-event addendum. PMCM groups the extra charges and waivers not yet on one and signs it; the client's
 * signature issues the supplementary billing statement.
 */
export const postEventAddendumRoutes = {
  list: defineRoute({
    method: "GET", path: "events/:eventId/post-event-addenda", roles: ["pmcm", "client"],
    response: postEventAddendaResponseSchema,
  }),
  prepare: defineRoute({
    method: "POST", path: "events/:eventId/post-event-addenda", roles: ["pmcm"],
    body: prepareAddendumSchema,
    response: postEventAddendumSchema,
    status: 201,
  }),
  sign: defineRoute({
    method: "POST", path: "events/:eventId/post-event-addenda/:addendumId/sign", roles: ["client"],
    body: signAddendumSchema,
    response: postEventAddendumSchema,
  }),
};
