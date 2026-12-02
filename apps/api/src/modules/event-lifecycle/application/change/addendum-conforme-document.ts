import { createHash } from 'node:crypto';

type ComparisonChange = { key: string; before: unknown; after: unknown };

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
