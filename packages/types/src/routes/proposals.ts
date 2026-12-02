import { z } from "zod";
import { proposalDraftSourceResponseSchema } from "../schemas/proposal-reads.js";
import { defineRoute } from "./define-route.js";

/** The proposal, beyond issuing and reviewing it. */
export const proposalRoutes = {
  /** PMCM: the latest issued version's estimate and wording, to start the next version from. */
  draftSource: defineRoute({
    method: "GET", path: "events/:eventId/proposal/draft-source", roles: ["pmcm"],
    response: proposalDraftSourceResponseSchema,
  }),
  /** UAT 4.7: the event's one conversation about its proposal, in Messages, created the first time it is opened. */
  conversation: defineRoute({
    method: "POST", path: "events/:eventId/proposal/conversation", roles: ["pmcm", "client"],
    response: z.object({ threadId: z.string().min(1) }),
  }),
};
