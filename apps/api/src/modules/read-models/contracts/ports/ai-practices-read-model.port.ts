import type { RiskLevel, ScopeChangeCategory, SupplierIncident } from '@prism/types';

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

export type InquiryAwaitingReply = { inquiryId: string; clientName: string; eventName: string; createdAt: Date };

export type ChangeRequestAwaitingReview = {
  requestId: string;
  eventId: string;
  title: string;
  category: ScopeChangeCategory;
  frozen: boolean;
  bookedSuppliers: Array<{ supplierName: string; category: string }>;
  unpaidPayments: Array<{ label: string; remaining: number; dueDate: Date }>;
};

export interface AiPracticesReadModel {
  findChangeRequestsAwaitingReview(input: { limit: number }): Promise<ChangeRequestAwaitingReview[]>;
  findInquiriesAwaitingReply(input: { createdBefore: Date; createdAfter: Date; limit: number }): Promise<InquiryAwaitingReply[]>;
  findNewInquiryEmail(inquiryId: string): Promise<string | null>;
  findInquiryAnsweredAt(inquiryId: string): Promise<Date | null>;
  findEventRiskFacts(input: { now: Date; limit: number; pendingFeature: string }): Promise<EventRiskFacts[]>;
  findRepeatSupplierProblems(input: { since: Date; now: Date; threshold: number; limit: number; pendingFeature: string }): Promise<RepeatSupplierProblem[]>;
}
