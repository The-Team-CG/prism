import { askPrismChatSchema, prismChatStreamEventSchema } from "../schemas/prism-chat.js";
import { defineStreamRoute } from "./define-route.js";

export const prismChatRoutes = {
  ask: defineStreamRoute({
    method: "POST", path: "events/:eventId/prism-chat", roles: ["pmcm", "coordinator"],
    body: askPrismChatSchema,
    events: prismChatStreamEventSchema,
  }),
};
