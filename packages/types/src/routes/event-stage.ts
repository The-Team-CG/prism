import { eventStageChecklistSchema } from "../schemas/stage-checklist.js";
import { defineRoute } from "./define-route.js";

export const eventStageRoutes = {
  checklist: defineRoute({
    method: "GET", path: "events/:eventId/stage-checklist", roles: ["pmcm"],
    response: eventStageChecklistSchema,
  }),
};
