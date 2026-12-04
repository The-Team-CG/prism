export const AI_SMALL_JOBS_READ_MODEL = Symbol('AI_SMALL_JOBS_READ_MODEL');

export type QuoteAwaitingReply = {
  requestId: string;
  eventId: string;
  supplierName: string;
  category: string;
  dueDate: Date;
};

export interface AiSmallJobsReadModel {
  findQuotesAwaitingReply(input: { dueBefore: Date; requestedBefore: Date; now: Date; limit: number }): Promise<QuoteAwaitingReply[]>;
  findQuoteRequestSupplierEmail(requestId: string): Promise<string | null>;
  findFirstQuoteAt(requestId: string): Promise<Date | null>;
}
