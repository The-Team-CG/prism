import type { RiskLevel, SupplierIncident } from '@prism/types';

export const AI_PRACTICES_READ_MODEL = Symbol('AI_PRACTICES_READ_MODEL');

export type RepeatSupplierProblem = {
  supplierId: string;
  supplierName: string;
  category: string;
  count: number;
  latestNoteId: string;
  incidents: SupplierIncident[];
};

export type EventRiskFacts = {
  eventId: string;
  eventName: string;
  eventDate: Date;
  assessment: { level: RiskLevel; revision: number } | null;
  openRiskSeverities: string[];
  unreplacedWithdrawals: Array<{ supplierName: string; category: string }>;
  overduePayments: Array<{ label: string; remaining: number; dueDate: Date }>;
};

export interface AiPracticesReadModel {
  findEventRiskFacts(input: { now: Date; limit: number; pendingFeature: string }): Promise<EventRiskFacts[]>;
  findRepeatSupplierProblems(input: { since: Date; now: Date; threshold: number; limit: number; pendingFeature: string }): Promise<RepeatSupplierProblem[]>;
}
