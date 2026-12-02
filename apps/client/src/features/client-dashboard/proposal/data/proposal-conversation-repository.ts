import { clientRoutesApi } from "@/lib/prism-api";

export const proposalConversationRepository = {
  open: (eventId: string) => clientRoutesApi.proposals.conversation({ params: { eventId } }),
};
