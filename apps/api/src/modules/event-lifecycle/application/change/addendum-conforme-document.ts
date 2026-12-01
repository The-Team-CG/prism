import { createHash } from 'node:crypto';

type ComparisonChange = { key: string; before: unknown; after: unknown };

/** Client-safe snapshot kept with each addendum conforme: contract-level changes only. Supplier quote lines are PMCM cost data and never enter the signed text. */
export type AddendumConformeSnapshot = {
  eventName: string;
  versionNumber: number;
  title: string;
  summary: string;
  financialDelta: number;
  comparison: { contract: ComparisonChange[] };
};

export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
