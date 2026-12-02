import type { OpsSupplierQuote, OpsSupplierQuoteRequest, OpsSupplierQuoteVersion, OpsSupplierSchedule } from '@prisma/client';
import { CONFIDENTIAL_EVENT_NAME, SupplierVerificationStatus, isSupplierBidIdentityHidden } from '@prism/kernel/event-core';
import type { PrismSupplierQuoteRequest, PrismSupplierQuoteVersion, PrismSupplierSchedule } from '@prism/types';
import { manilaCalendarDate } from '../../domain/supplier-quote-request.policy';

function isoDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function timestamp(value: Date) {
  return value.toISOString();
}

/** An optional moment as ISO, or null. */
function timestampOrNull(value: Date | null | undefined): string | null {
  return value ? timestamp(value) : null;
}

/** The latest contract version's review state, as the supplier reads it. */
function contractReviewStatusOf(reviewStatus: string | undefined): NonNullable<PrismSupplierQuoteRequest['contractReviewStatus']> {
  return reviewStatus === 'submitted' || reviewStatus === 'accepted' || reviewStatus === 'changes_requested' ? reviewStatus : 'missing';
}

export function mapSupplierQuoteRequest(request: OpsSupplierQuoteRequest & { contractVersions?: Array<{ reviewStatus: string }>; round?: { roundNumber: number } | null }) {
  return {
    id: request.id,
    eventId: request.eventId,
    supplierId: request.supplierId ?? undefined,
    categoryId: request.categoryId ?? undefined,
    roundId: request.roundId ?? undefined,
    roundNumber: request.round?.roundNumber,
    supplierName: request.supplierName,
    category: request.category,
    message: request.message,
    dueDate: request.dueDate ? manilaCalendarDate(request.dueDate) : null,
    confidentialBid: request.confidentialBid,
    status: request.status,
    revisionNote: request.revisionNote ?? null,
    revisionDueAt: timestampOrNull(request.revisionDueAt),
    assignmentStatus: request.assignmentStatus ?? 'pending_confirmation',
    assignmentConfirmedAt: timestampOrNull(request.assignmentConfirmedAt),
    readinessStatus: request.readinessStatus ?? 'not_requested',
    readinessConfirmedAt: timestampOrNull(request.readinessConfirmedAt),
    readinessNotes: request.readinessNotes ?? '',
    eventDayStatus: request.eventDayStatus ?? 'not_started',
    eventDayStatusAt: timestampOrNull(request.eventDayStatusAt),
    eventDayStatusBy: request.eventDayStatusBy ?? '',
    eventDayNotes: request.eventDayNotes ?? '',
    eventDayVerificationStatus: request.eventDayVerificationStatus ?? SupplierVerificationStatus.SelfReported,
    eventDayVerifiedAt: timestampOrNull(request.eventDayVerifiedAt),
    eventDayVerifiedBy: request.eventDayVerifiedBy ?? null,
    eventDayVerificationNotes: request.eventDayVerificationNotes ?? '',
    statusPhotoFileName: request.statusPhotoFileName ?? null,
    contractDocumentId: request.contractDocumentId ?? null,
    contractReviewStatus: request.contractVersions ? contractReviewStatusOf(request.contractVersions[0]?.reviewStatus) : undefined,
    createdAt: timestamp(request.createdAt),
  };
}

/**
 * Final supplier-boundary sanitization for an already-projected request. Use it on any value that may come
 * from a stored idempotency receipt, which replays the projected result verbatim.
 */
export function omitPmcmReviewFields<T extends { eventDayVerifiedBy?: string | null; eventDayVerificationNotes?: string }>(request: T) {
  const { eventDayVerificationNotes: _notes, eventDayVerifiedBy: _verifiedBy, ...safeRequest } = request;
  return safeRequest;
}

/**
 * Supplier-visible request projection. PMCM verification notes and verifier identity are private
 * review data (FL-022): every supplier-reachable response uses this instead of mapSupplierQuoteRequest.
 */
export function mapSupplierQuoteRequestForSupplier(request: Parameters<typeof mapSupplierQuoteRequest>[0]) {
  return omitPmcmReviewFields(mapSupplierQuoteRequest(request));
}

/** A quote row, optionally read with its stored versions. */
export type SupplierQuoteRow = OpsSupplierQuote & { versions?: OpsSupplierQuoteVersion[] };

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** One stored version, as PMCM sees it. `mapQuoteVersionForSupplier` drops the PMCM-only range flag. */
export function mapQuoteVersion(version: OpsSupplierQuoteVersion): PrismSupplierQuoteVersion {
  return {
    versionNumber: version.versionNumber,
    amount: version.amount,
    inclusions: stringList(version.inclusions),
    paymentTerms: version.paymentTerms,
    notes: version.notes,
    askedNote: version.askedNote,
    outsideAcceptableRange: version.outsideAcceptableRange,
    createdAt: timestamp(version.createdAt),
  };
}

export function mapQuoteVersionForSupplier(version: OpsSupplierQuoteVersion): PrismSupplierQuoteVersion {
  const { outsideAcceptableRange: _pmcmOnly, ...safe } = mapQuoteVersion(version);
  return safe;
}

export function mapSupplierQuote(quote: SupplierQuoteRow) {
  const inclusions = stringList(quote.inclusions);
  return {
    id: quote.id,
    eventId: quote.eventId,
    requestId: quote.requestId ?? undefined,
    supplierId: quote.supplierId ?? undefined,
    categoryId: quote.categoryId ?? undefined,
    supplierName: quote.supplierName,
    category: quote.category,
    amount: quote.amount,
    inclusions,
    paymentTerms: quote.paymentTerms,
    notes: quote.notes,
    acceptableMin: quote.acceptableMin ?? null,
    acceptableMax: quote.acceptableMax ?? null,
    outsideAcceptableRange: quote.outsideAcceptableRange,
    status: quote.status,
    revisionNumber: quote.revisionNumber ?? 1,
    previousAmount: quote.previousAmount ?? null,
    revisedAt: quote.revisedAt ? timestamp(quote.revisedAt) : null,
    selectedAt: quote.selectedAt ? timestamp(quote.selectedAt) : null,
    lockedAt: quote.lockedAt ? timestamp(quote.lockedAt) : null,
    createdAt: timestamp(quote.createdAt),
    updatedAt: timestamp(quote.updatedAt),
    ...(quote.versions
      ? { versions: [...quote.versions].sort((left, right) => left.versionNumber - right.versionNumber).map(mapQuoteVersion) }
      : {}),
  };
}

export function mapSupplierSchedule(schedule: OpsSupplierSchedule, supplierName: string): PrismSupplierSchedule {
  return {
    id: schedule.id,
    eventId: schedule.eventId,
    requestId: schedule.requestId,
    supplierName,
    ingressAt: timestamp(schedule.ingressAt),
    egressAt: timestamp(schedule.egressAt),
    location: schedule.location,
    notes: schedule.notes,
    status: schedule.status,
    createdAt: timestamp(schedule.createdAt),
    updatedAt: timestamp(schedule.updatedAt),
  };
}

export function mapSupplierQuoteForSupplier(quote: SupplierQuoteRow) {
  const { acceptableMin, acceptableMax, outsideAcceptableRange, versions, ...safeQuote } = mapSupplierQuote(quote);
  return {
    ...safeQuote,
    ...(versions ? { versions: versions.map(({ outsideAcceptableRange: _pmcmOnly, ...version }) => version) } : {}),
  };
}
