import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';

export type ProposalReviewOwnerUpdate = {
  eventId: string;
  expectedRevisionCount: number;
  nextStatus: string;
  nextRevisionCount: number;
  reviewedAt: Date | null;
  reviewedBy: string | null;
};

export interface ProposalReviewOwner {
  updateProposalReview(input: ProposalReviewOwnerUpdate, transaction: PrismTransactionContext): Promise<number>;
}

export const PROPOSAL_REVIEW_OWNER = Symbol('PROPOSAL_REVIEW_OWNER');
