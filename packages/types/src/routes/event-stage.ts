import { eventStageChecklistSchema } from "../schemas/stage-checklist.js";
import { defineRoute } from "./define-route.js";

/** Where an event stands in its lifecycle. PMCM only. */
export const eventStageRoutes = {
  /** The event's stage, what finishes it, and when each earlier gate passed: the Event Command overview. */
  checklist: defineRoute({
    method: "GET", path: "events/:eventId/stage-checklist", roles: ["pmcm"],
    response: eventStageChecklistSchema,
  }),
};
