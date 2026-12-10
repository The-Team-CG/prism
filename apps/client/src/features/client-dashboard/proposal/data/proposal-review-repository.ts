import { clientApi, clientRoutesApi } from "@/lib/prism-api";
import type { PrismEvent, ReviewEventProposalInput } from "@prism/types";

export const proposalReviewRepository = {
  latest(eventId: string) {
    return clientRoutesApi.proposals.latest({ params: { eventId } });
  },
  review(eventId: string, input: ReviewEventProposalInput): Promise<PrismEvent> {
    return clientApi.events.reviewProposal(eventId, input);
  },
};
