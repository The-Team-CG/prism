import { z } from "zod";
import { eventProposalResponseSchema, proposalDraftSourceResponseSchema } from "../schemas/proposal-reads.js";
import { defineRoute } from "./define-route.js";

export const proposalRoutes = {
  latest: defineRoute({
    method: "GET", path: "events/:eventId/proposal", roles: ["pmcm", "client"],
    response: eventProposalResponseSchema,
  }),
  draftSource: defineRoute({
    method: "GET", path: "events/:eventId/proposal/draft-source", roles: ["pmcm"],
    response: proposalDraftSourceResponseSchema,
  }),
  conversation: defineRoute({
    method: "POST", path: "events/:eventId/proposal/conversation", roles: ["pmcm", "client"],
    response: z.object({ threadId: z.string().min(1) }),
  }),
};
