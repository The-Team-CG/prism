import { z } from "zod";
import { defineRoute } from "./define-route.js";

export const fileRequestRemovedSchema = z.object({ eventId: z.string(), key: z.string(), removed: z.literal(true) });
export type PrismFileRequestRemoved = z.infer<typeof fileRequestRemovedSchema>;

export const fileRequestRemindedSchema = z.object({ eventId: z.string(), key: z.string(), reminded: z.array(z.string()) });
export type PrismFileRequestReminded = z.infer<typeof fileRequestRemindedSchema>;

export const fileRequestRoutes = {
  remove: defineRoute({
    method: "DELETE", path: "events/:eventId/file-requirements/:key", roles: ["pmcm"],
    response: fileRequestRemovedSchema,
  }),
  remind: defineRoute({
    method: "POST", path: "events/:eventId/file-requirements/:key/remind", roles: ["pmcm"],
    response: fileRequestRemindedSchema,
  }),
};
