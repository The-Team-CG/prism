import type { PAREBudgetAnalysis, PARECandidate, PAREContext } from './pare.types';
import { canonicalJson } from '../json-digest';
import { redactString } from '../gateway/pii-redaction';


export const MASKED_CANDIDATE_REASON = 'Ranked replacement candidate';
const MASKED_EVENT_NAME = 'Event';
const MASKED_CLIENT_NAME = 'Client A';
const MASKED_SUPPLIER_NAME = 'Supplier X';
const MASKED_SUPPLIER_ID = 'withdrawn-supplier';

export class PareModelViewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PareModelViewError';
  }
}

function aliasId(index: number): string {
  return `candidate-${index + 1}`;
}

function aliasName(index: number): string {
  return `Candidate ${index + 1}`;
}

function aliasCandidate(candidate: PARECandidate, index: number): PARECandidate {
  return {
    ...candidate,
    supplierId: aliasId(index),
    supplierName: aliasName(index),
    reason: MASKED_CANDIDATE_REASON,
  };
}

function candidateIndex(candidates: readonly PARECandidate[], supplierId: string): number {
  return candidates.findIndex((candidate) => candidate.supplierId === supplierId);
}

export function maskBudgetAnalysis(
  candidates: readonly PARECandidate[],
  analysis: PAREBudgetAnalysis,
): PAREBudgetAnalysis | null {
  const index = candidateIndex(candidates, analysis.selectedCandidate.supplierId);
  if (index < 0) return null;
  return { ...analysis, selectedCandidate: aliasCandidate(analysis.selectedCandidate, index) };
}

export function maskPareContext(ctx: PAREContext): PAREContext {
  const candidates = ctx.candidates ?? [];
  const masked: PAREContext = {
    ...ctx,
    eventName: MASKED_EVENT_NAME,
    clientName: MASKED_CLIENT_NAME,
    withdrawnSupplier: { ...ctx.withdrawnSupplier, id: MASKED_SUPPLIER_ID, name: MASKED_SUPPLIER_NAME },
    clientPreferences: ctx.clientPreferences.map((preference) => redactString(preference)),
  };
  if (ctx.candidates) masked.candidates = candidates.map(aliasCandidate);
  if (ctx.budgetAnalysis) {
    const budget = maskBudgetAnalysis(candidates, ctx.budgetAnalysis);
    if (!budget) throw new PareModelViewError('The selected PARE candidate is not one of the ranked candidates');
    masked.budgetAnalysis = budget;
  }
  return masked;
}

export function unmaskBudgetAnalysis(
  candidates: readonly PARECandidate[],
  modelOutput: PAREBudgetAnalysis,
): PAREBudgetAnalysis {
  const index = candidates.findIndex((_, position) => modelOutput.selectedCandidate.supplierId === aliasId(position));
  const real = index < 0 ? undefined : candidates[index];
  if (!real || canonicalJson(modelOutput.selectedCandidate) !== canonicalJson(aliasCandidate(real, index))) {
    throw new PareModelViewError('The selected candidate is not an unchanged copy of a ranked candidate');
  }
  return { ...modelOutput, selectedCandidate: { ...real } };
}
