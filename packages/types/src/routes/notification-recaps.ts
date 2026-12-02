import { endOfDayRecapSendResultSchema } from "../schemas/notification-preferences.js";
import { defineRoute } from "./define-route.js";

export const endOfDayRecapRoutes = {
  sendNow: defineRoute({
    method: "POST", path: "notifications/end-of-day-recap/send", roles: ["pmcm"],
    response: endOfDayRecapSendResultSchema,
  }),
};
