import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import type { PrismProposalPackage } from '@prism/types';

export const CONFORME_COMMERCIAL_SOURCE = Symbol('CONFORME_COMMERCIAL_SOURCE');

export interface ApprovedProposalPackage {
  versionNumber: number;
  title: string;
  option: 'A' | 'B' | null;
  package: PrismProposalPackage;
}

export interface ConformeCommercialSource {
  approvedPackage(eventId: string, context?: PrismTransactionContext): Promise<ApprovedProposalPackage | null>;
  payTo(context?: PrismTransactionContext): Promise<Array<{ label: string; details: string }>>;
}
