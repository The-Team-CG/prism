import { describe, expect, it } from 'vitest';
import { SupplierQuoteRequestStatus, SupplierQuoteStatus } from '@prism/kernel/event-core';
import {
  isSupplierQuoteLocked,
  isSupplierQuoteRequestClosed,
  manilaCalendarDate,
  quoteDeadlineInstant,
  resolveQuoteRequestStatus,
} from './supplier-quote-request.policy';

describe('quote deadlines', () => {
  it('keep a request open through the end of the chosen Philippine day, however the date was sent', () => {
    expect(quoteDeadlineInstant(new Date('2026-11-12')).toISOString()).toBe('2026-11-12T15:59:59.999Z');
    expect(quoteDeadlineInstant(new Date('2026-11-12T23:30:00+08:00')).toISOString()).toBe('2026-11-12T15:59:59.999Z');
    expect(quoteDeadlineInstant(new Date('2026-11-12T00:30:00+08:00')).toISOString()).toBe('2026-11-12T15:59:59.999Z');
  });

  it('read back as the Philippine calendar date, including deadlines stored at Manila midnight', () => {
    expect(manilaCalendarDate(new Date('2026-11-12T15:59:59.999Z'))).toBe('2026-11-12');
    expect(manilaCalendarDate(new Date('2026-11-11T16:00:00.000Z'))).toBe('2026-11-12');
  });
});

describe('isSupplierQuoteRequestClosed', () => {
  it('treats Selected, Closed, and Expired as closed', () => {
    expect(isSupplierQuoteRequestClosed(SupplierQuoteRequestStatus.Selected)).toBe(true);
    expect(isSupplierQuoteRequestClosed(SupplierQuoteRequestStatus.Closed)).toBe(true);
    expect(isSupplierQuoteRequestClosed(SupplierQuoteRequestStatus.Expired)).toBe(true);
  });

  it('treats Open, Submitted, RevisionRequested, and Revised as still active', () => {
    expect(isSupplierQuoteRequestClosed(SupplierQuoteRequestStatus.Open)).toBe(false);
    expect(isSupplierQuoteRequestClosed(SupplierQuoteRequestStatus.Submitted)).toBe(false);
    expect(isSupplierQuoteRequestClosed(SupplierQuoteRequestStatus.RevisionRequested)).toBe(false);
    expect(isSupplierQuoteRequestClosed(SupplierQuoteRequestStatus.Revised)).toBe(false);
  });

  it('treats an unrecognized status as not closed', () => {
    expect(isSupplierQuoteRequestClosed('made-up-status')).toBe(false);
  });
});

describe('isSupplierQuoteLocked', () => {
  it('treats Selected and Locked as locked', () => {
    expect(isSupplierQuoteLocked(SupplierQuoteStatus.Selected)).toBe(true);
    expect(isSupplierQuoteLocked(SupplierQuoteStatus.Locked)).toBe(true);
  });

  it('treats Received, Revised, and NotSelected as not locked', () => {
    expect(isSupplierQuoteLocked(SupplierQuoteStatus.Received)).toBe(false);
    expect(isSupplierQuoteLocked(SupplierQuoteStatus.Revised)).toBe(false);
    expect(isSupplierQuoteLocked(SupplierQuoteStatus.NotSelected)).toBe(false);
  });
});

describe('resolveQuoteRequestStatus', () => {
  const now = new Date('2026-11-20T12:00:00+08:00');
  const before = new Date('2026-11-19T12:00:00+08:00');
  const after = new Date('2026-11-21T12:00:00+08:00');

  it('expires an Open request whose due date passed without a quote, and leaves a future or missing one open', () => {
    expect(resolveQuoteRequestStatus({ status: SupplierQuoteRequestStatus.Open, dueDate: before }, now).status).toBe(SupplierQuoteRequestStatus.Expired);
    expect(resolveQuoteRequestStatus({ status: SupplierQuoteRequestStatus.Open, dueDate: after }, now).status).toBe(SupplierQuoteRequestStatus.Open);
    expect(resolveQuoteRequestStatus({ status: SupplierQuoteRequestStatus.Open, dueDate: null }, now).status).toBe(SupplierQuoteRequestStatus.Open);
  });

  it("lets PMCM's unanswered ask lapse at its own due date: the last quote stands and the ask is cleared", () => {
    const asked = { status: SupplierQuoteRequestStatus.RevisionRequested, dueDate: before, revisionNote: 'Lower it.', revisionDueAt: after };
    expect(resolveQuoteRequestStatus(asked, now)).toEqual(asked);
    expect(resolveQuoteRequestStatus({ ...asked, revisionDueAt: before }, now)).toMatchObject({ status: SupplierQuoteRequestStatus.Submitted, revisionNote: null, revisionDueAt: null });
  });

  it('leaves a request with a quote, or a decided one, as it is', () => {
    for (const status of [SupplierQuoteRequestStatus.Submitted, SupplierQuoteRequestStatus.Revised, SupplierQuoteRequestStatus.Selected, SupplierQuoteRequestStatus.Closed]) {
      expect(resolveQuoteRequestStatus({ status, dueDate: before }, now).status).toBe(status);
    }
  });
});
