import { aiProposedActionsSchema, type AiAction } from '@prism/types';
import type { PAREResult } from './pare.types';

export const PARE_SUGGESTION_LIFETIME_MS = 72 * 60 * 60 * 1000;

export function pareSuggestedActions(result: Pick<PAREResult, 'eventId' | 'budgetAnalysis'>, categoryId: string | null): AiAction[] {
  const candidate = result.budgetAnalysis?.selectedCandidate;
  if (!categoryId || !candidate?.supplierId || !candidate.supplierName) return [];
  return aiProposedActionsSchema.parse([
    { kind: 'request_supplier_quote', eventId: result.eventId, categoryId, supplierId: candidate.supplierId, supplierName: candidate.supplierName },
  ]);
}
