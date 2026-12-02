import type { ApprovedWorkFactsShape, MilestoneFactsShape } from './date-change-facts.types';

export type { ApprovedWorkFactsShape, MilestoneFactsShape } from './date-change-facts.types';

export interface DateChangeSupplierFacts {
  requestId: string;
  supplierId: string | null;
  supplierName: string;
  category: string;
  assignmentStatus: string;
  blockedOnNewDate: boolean;
  otherEventsOnNewDate: string[];
}

export interface DateChangeFacts {
  eventId: string;
  eventName: string;
  eventDate: Date;
  archived: boolean;
  suppliers: DateChangeSupplierFacts[];
  milestones: MilestoneFactsShape[];
  approved: ApprovedWorkFactsShape;
}

export interface DateChangeFactsReader {
  getFacts(eventId: string, newDateKey: string | null): Promise<DateChangeFacts | null>;
}

export const DATE_CHANGE_FACTS_READER = Symbol('DATE_CHANGE_FACTS_READER');
