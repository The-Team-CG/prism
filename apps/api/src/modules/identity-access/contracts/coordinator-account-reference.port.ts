import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';

export interface CoordinatorAccountEligibilityReader {
  isCoordinatorAccountEligible(userId: string, transaction?: PrismTransactionContext): Promise<boolean>;
  listPmcmAdminEmails(transaction?: PrismTransactionContext): Promise<string[]>;
}

export const COORDINATOR_ACCOUNT_ELIGIBILITY_READER = Symbol('COORDINATOR_ACCOUNT_ELIGIBILITY_READER');