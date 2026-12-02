import {
  SupplierQuoteRequestStatus,
  SupplierQuoteStatus,
  isOpsConstantValue,
} from '@prism/kernel/event-core';

const CLOSED_REQUEST_STATUSES: ReadonlySet<string> = new Set([
  SupplierQuoteRequestStatus.Selected,
  SupplierQuoteRequestStatus.Closed,
  SupplierQuoteRequestStatus.Expired,
]);

const LOCKED_QUOTE_STATUSES: ReadonlySet<string> = new Set([
  SupplierQuoteStatus.Selected,
  SupplierQuoteStatus.Locked,
]);


const MANILA_UTC_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The Philippine calendar date (YYYY-MM-DD) of an instant. The Philippines has no daylight saving. */
export function manilaCalendarDate(value: Date): string {
  return new Date(value.getTime() + MANILA_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

/** A quote deadline is a Philippine calendar date: the request stays open through the end of that day. */
export function quoteDeadlineInstant(value: Date): Date {
  return new Date(`${manilaCalendarDate(value)}T23:59:59.999+08:00`);
}

/**
 * A quote request is closed once a supplier has been Selected for the
 * category, the request itself was explicitly Closed (e.g. superseded by
 * another selection), or it Expired past its due date. No further
 * submit/revise activity is accepted against a closed request.
 */
export function isSupplierQuoteRequestClosed(status: string): boolean {
  return CLOSED_REQUEST_STATUSES.has(status);
}

/**
 * A supplier quote is locked once it has been Selected or explicitly
 * Locked; locked quotes reject further revision and re-selecting one is a
 * safe no-op rather than an error.
 */
export function isSupplierQuoteLocked(status: string): boolean {
  return LOCKED_QUOTE_STATUSES.has(status);
}

/**
 * Where a quote request stands now. An Open request past its due date without a quote has Expired. PMCM's ask for a
 * revised quote that passed its own due date unanswered has lapsed: the supplier's last quote stands, so the request is
 * Submitted again and the ask is cleared. Every other status passes through unchanged.
 */
export function resolveQuoteRequestStatus<R extends { status: string; dueDate: Date | null; revisionNote?: string | null; revisionDueAt?: Date | null }>(
  request: R,
  now: Date = new Date(),
): R {
  if (!isOpsConstantValue(SupplierQuoteRequestStatus, request.status)) return request;
  if (request.status === SupplierQuoteRequestStatus.Open && request.dueDate && request.dueDate.getTime() < now.getTime()) {
    return { ...request, status: SupplierQuoteRequestStatus.Expired };
  }
  if (request.status === SupplierQuoteRequestStatus.RevisionRequested && (!request.revisionDueAt || request.revisionDueAt.getTime() < now.getTime())) {
    return { ...request, status: SupplierQuoteRequestStatus.Submitted, revisionNote: null, revisionDueAt: null };
  }
  return request;
}

