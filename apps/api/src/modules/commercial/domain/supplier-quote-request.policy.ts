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

export function manilaCalendarDate(value: Date): string {
  return new Date(value.getTime() + MANILA_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

export function quoteDeadlineInstant(value: Date): Date {
  return new Date(`${manilaCalendarDate(value)}T23:59:59.999+08:00`);
}

export function isSupplierQuoteRequestClosed(status: string): boolean {
  return CLOSED_REQUEST_STATUSES.has(status);
}

export function isSupplierQuoteLocked(status: string): boolean {
  return LOCKED_QUOTE_STATUSES.has(status);
}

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

