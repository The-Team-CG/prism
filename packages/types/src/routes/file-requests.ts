import { z } from "zod";
import { defineRoute } from "./define-route.js";

export const fileRequestRemovedSchema = z.object({ eventId: z.string(), key: z.string(), removed: z.literal(true) });
export type PrismFileRequestRemoved = z.infer<typeof fileRequestRemovedSchema>;

/** Who a reminder reached: the client, a coordinator, or a supplier by name. Empty when everyone already sent theirs. */
export const fileRequestRemindedSchema = z.object({ eventId: z.string(), key: z.string(), reminded: z.array(z.string()) });
export type PrismFileRequestReminded = z.infer<typeof fileRequestRemindedSchema>;

/** A file PMCM asked for: taken back when it is no longer needed, or chased with a reminder to whoever has not sent it. */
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
