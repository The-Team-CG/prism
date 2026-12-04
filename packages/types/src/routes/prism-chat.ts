import { askPrismChatSchema, prismChatAnswerSchema } from "../schemas/prism-chat.js";
import { defineRoute } from "./define-route.js";

export const prismChatRoutes = {
  ask: defineRoute({
    method: "POST", path: "events/:eventId/prism-chat", roles: ["pmcm", "coordinator"],
    body: askPrismChatSchema,
    response: prismChatAnswerSchema,
  }),
};
