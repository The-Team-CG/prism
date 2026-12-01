import { endOfDayRecapSendResultSchema } from "../schemas/notification-preferences.js";
import { defineRoute } from "./define-route.js";

/** The end-of-day recap email. PMCM only. */
export const endOfDayRecapRoutes = {
  /** Emails the signed-in PMCM admin the recap of today so far. */
  sendNow: defineRoute({
    method: "POST", path: "notifications/end-of-day-recap/send", roles: ["pmcm"],
    response: endOfDayRecapSendResultSchema,
  }),
};
