import { clientRoutesApi } from "@/lib/prism-api";

/** UAT 4.7: the event's one conversation with PMCM about its proposal, opened (and created) on request. */
export const proposalConversationRepository = {
  open: (eventId: string) => clientRoutesApi.proposals.conversation({ params: { eventId } }),
};
