import type { CreateCostEstimateInput, IssueProposalVersionInput, ProposalDraftRequest } from "@prism/types";
import { eventApi, pmcmApi } from "@/lib/prism-api";

export const proposalIssuerRepository = {
  latest: (eventId: string) => eventApi.commercial.proposal(eventId),
  /** UAT 4.6: the latest issued version's estimate and wording, to start the next version from. */
  draftSource: (eventId: string) => pmcmApi.proposals.draftSource({ params: { eventId } }),
  /** UAT 4.7: the event's one conversation with the client about its proposal. */
  openConversation: (eventId: string) => pmcmApi.proposals.conversation({ params: { eventId } }),
  createEstimate: (eventId: string, input: CreateCostEstimateInput) => eventApi.commercial.createCostEstimate(eventId, input),
  issue: (eventId: string, input: IssueProposalVersionInput) => eventApi.commercial.issueProposalVersion(eventId, input),
  selectedQuoteLines: (eventId: string) => eventApi.commercial.selectedQuoteLines(eventId),
  previousEstimates: (eventId: string) => eventApi.commercial.previousCostEstimates(eventId),
  draftWording: (input: ProposalDraftRequest) => eventApi.commercial.draftProposalWording(input),
};
