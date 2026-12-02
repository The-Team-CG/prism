import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import type { AddendumPlannedImpacts } from '@prism/types';

export type AddendumQuotePriceChange = {
  quoteId: string;
  amount: number;
};

export type CommercialAddendumImpact = {
  targetType: 'billing_source' | 'supplier_quote';
  targetId: string;
  beforeValue: Record<string, unknown>;
  afterValue: Record<string, unknown>;
  deltaAmount: number;
};

export type PreviewCommercialAddendumInput = {
  eventId: string;
  financialDelta: number;
  quotePriceChanges: AddendumQuotePriceChange[];
};

export type ApplyCommercialAddendumInput = {
  eventId: string;
  addendumId: string;
  versionNumber: number;
  plan: AddendumPlannedImpacts;
};

export type RecordAddendumConformeInput = {
  eventId: string;
  addendumId: string;
  billingSourceId: string;
  versionNumber: number;
  executionId: string;
  documentSha256: string;
  executedAt: string;
};

export type CommercialAddendumConformeTrace = {
  billingSourceId: string;
};

export interface CommercialAddendumImpactWriter {
  preview(input: PreviewCommercialAddendumInput, transaction: PrismTransactionContext): Promise<AddendumPlannedImpacts>;
  apply(input: ApplyCommercialAddendumInput, transaction: PrismTransactionContext): Promise<CommercialAddendumImpact[]>;
  recordConformeExecution(input: RecordAddendumConformeInput, transaction: PrismTransactionContext): Promise<CommercialAddendumConformeTrace | null>;
}

export const COMMERCIAL_ADDENDUM_IMPACT_WRITER = Symbol('COMMERCIAL_ADDENDUM_IMPACT_WRITER');
