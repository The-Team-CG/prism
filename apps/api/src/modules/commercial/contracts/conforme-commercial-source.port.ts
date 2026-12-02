import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import type { PrismProposalPackage } from '@prism/types';

export const CONFORME_COMMERCIAL_SOURCE = Symbol('CONFORME_COMMERCIAL_SOURCE');

/** The proposal package the client approved: Option A, or Option B when they chose it. */
export interface ApprovedProposalPackage {
  versionNumber: number;
  title: string;
  /** Null for a one-package proposal; A or B when the proposal offered two. */
  option: 'A' | 'B' | null;
  package: PrismProposalPackage;
}

/**
 * UAT 5.1: what the conforme states from Commercial: the approved package and where PMCM is paid. Event Lifecycle builds
 * the conforme from it and never reads proposals or payment details itself.
 */
export interface ConformeCommercialSource {
  /** Null when the event has no approved proposal, or a two-package one whose option the client has not chosen. */
  approvedPackage(eventId: string, context?: PrismTransactionContext): Promise<ApprovedProposalPackage | null>;
  /** PMCM's payment methods that are on, as a document prints them. */
  payTo(context?: PrismTransactionContext): Promise<Array<{ label: string; details: string }>>;
}
