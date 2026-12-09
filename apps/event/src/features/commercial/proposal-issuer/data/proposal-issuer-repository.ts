import type { CreateCostEstimateInput, IssueProposalVersionInput, ProposalDraftRequest } from "@prism/types";
import { getStorageObjectDownload } from "@prism/api-client";
import { canvaRepository } from "@/features/event-settings/canva/data/canva-repository";
import { eventApi, pmcmApi } from "@/lib/prism-api";

export const proposalIssuerRepository = {
  latest: (eventId: string) => eventApi.commercial.proposal(eventId),
  draftSource: (eventId: string) => pmcmApi.proposals.draftSource({ params: { eventId } }),
  openConversation: (eventId: string) => pmcmApi.proposals.conversation({ params: { eventId } }),
  createEstimate: (eventId: string, input: CreateCostEstimateInput) => eventApi.commercial.createCostEstimate(eventId, input),
  issue: (eventId: string, input: IssueProposalVersionInput) => eventApi.commercial.issueProposalVersion(eventId, input),
  selectedQuoteLines: (eventId: string) => eventApi.commercial.selectedQuoteLines(eventId),
  previousEstimates: (eventId: string) => eventApi.commercial.previousCostEstimates(eventId),
  draftWording: (input: ProposalDraftRequest) => eventApi.commercial.draftProposalWording(input),
  downloadPdf: (objectId: string) => getStorageObjectDownload(objectId, {}),
  canvaConnection: () => canvaRepository.status(),
  canvaDesign: (eventId: string) => canvaRepository.proposal(eventId),
};
