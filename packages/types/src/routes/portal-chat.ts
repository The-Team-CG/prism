import { askPrismChatSchema } from "../schemas/prism-chat.js";
import { portalChatStreamEventSchema } from "../schemas/portal-chat.js";
import { defineStreamRoute } from "./define-route.js";

export const portalChatRoutes = {
  askAsClient: defineStreamRoute({
    method: "POST", path: "client/prism-chat", roles: ["client"],
    body: askPrismChatSchema,
    events: portalChatStreamEventSchema,
  }),
  askAsSupplier: defineStreamRoute({
    method: "POST", path: "supplier/prism-chat", roles: ["supplier"],
    body: askPrismChatSchema,
    events: portalChatStreamEventSchema,
  }),
  askAsGuest: defineStreamRoute({
    method: "POST", path: "guest/events/:accessCode/prism-chat", roles: ["guest"],
    body: askPrismChatSchema,
    events: portalChatStreamEventSchema,
  }),
  askAsVisitor: defineStreamRoute({
    method: "POST", path: "public/prism-chat", roles: ["client"],
    body: askPrismChatSchema,
    events: portalChatStreamEventSchema,
  }),
};
