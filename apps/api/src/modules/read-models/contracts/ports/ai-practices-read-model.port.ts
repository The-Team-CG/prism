import type { SupplierIncident } from '@prism/types';

export const AI_PRACTICES_READ_MODEL = Symbol('AI_PRACTICES_READ_MODEL');

export type RepeatSupplierProblem = {
  supplierId: string;
  supplierName: string;
  category: string;
  count: number;
  latestNoteId: string;
  incidents: SupplierIncident[];
};

export interface AiPracticesReadModel {
  findRepeatSupplierProblems(input: { since: Date; now: Date; threshold: number; limit: number; pendingFeature: string }): Promise<RepeatSupplierProblem[]>;
}
