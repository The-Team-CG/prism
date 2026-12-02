import {
  addendumConformeExecutionSchema,
  postEventAddendaResponseSchema,
  postEventAddendumSchema,
  prepareAddendumSchema,
  signAddendumSchema,
} from "../schemas/conforme-document.js";
import { defineRoute } from "./define-route.js";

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
