import { z } from "zod";
import { proposalDraftSourceResponseSchema } from "../schemas/proposal-reads.js";
import { defineRoute } from "./define-route.js";

export const proposalRoutes = {
  draftSource: defineRoute({
    method: "GET", path: "events/:eventId/proposal/draft-source", roles: ["pmcm"],
    response: proposalDraftSourceResponseSchema,
  }),
  conversation: defineRoute({
    method: "POST", path: "events/:eventId/proposal/conversation", roles: ["pmcm", "client"],
    response: z.object({ threadId: z.string().min(1) }),
  }),
};
