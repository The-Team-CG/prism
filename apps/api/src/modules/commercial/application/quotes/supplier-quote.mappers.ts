import type { OpsSupplierQuote, OpsSupplierQuoteRequest, OpsSupplierQuoteVersion, OpsSupplierSchedule } from '@prisma/client';
import { CONFIDENTIAL_EVENT_NAME, SupplierVerificationStatus, isSupplierBidIdentityHidden } from '@prism/kernel/event-core';
import type { PrismSupplierQuoteRequest, PrismSupplierQuoteVersion, PrismSupplierSchedule } from '@prism/types';
import { manilaCalendarDate } from '../../domain/supplier-quote-request.policy';
import type { QuoteRequestTokenDetail } from './commercial-workflow.service';

function isoDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function timestamp(value: Date) {
  return value.toISOString();
}

export function mapSupplierQuoteRequest(request: OpsSupplierQuoteRequest & { contractVersions?: Array<{ reviewStatus: string }>; round?: { roundNumber: number } | null }) {
  const reviewStatus = request.contractVersions?.[0]?.reviewStatus;
  const contractReviewStatus: NonNullable<PrismSupplierQuoteRequest['contractReviewStatus']> = reviewStatus === 'submitted' || reviewStatus === 'accepted' || reviewStatus === 'changes_requested'
    ? reviewStatus : 'missing';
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
    accessToken: request.accessToken,
    confidentialBid: request.confidentialBid,
    status: request.status,
    assignmentStatus: request.assignmentStatus ?? 'pending_confirmation',
    assignmentConfirmedAt: request.assignmentConfirmedAt ? timestamp(request.assignmentConfirmedAt) : null,
    readinessStatus: request.readinessStatus ?? 'not_requested',
    readinessConfirmedAt: request.readinessConfirmedAt ? timestamp(request.readinessConfirmedAt) : null,
    readinessNotes: request.readinessNotes ?? '',
    eventDayStatus: request.eventDayStatus ?? 'not_started',
    eventDayStatusAt: request.eventDayStatusAt ? timestamp(request.eventDayStatusAt) : null,
    eventDayStatusBy: request.eventDayStatusBy ?? '',
    eventDayNotes: request.eventDayNotes ?? '',
    eventDayVerificationStatus: request.eventDayVerificationStatus ?? SupplierVerificationStatus.SelfReported,
    eventDayVerifiedAt: request.eventDayVerifiedAt ? timestamp(request.eventDayVerifiedAt) : null,
    eventDayVerifiedBy: request.eventDayVerifiedBy ?? null,
    eventDayVerificationNotes: request.eventDayVerificationNotes ?? '',
    statusPhotoFileName: request.statusPhotoFileName ?? null,
    contractDocumentId: request.contractDocumentId ?? null,
    contractReviewStatus: request.contractVersions ? contractReviewStatus : undefined,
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

function mapQuoteVersion(version: OpsSupplierQuoteVersion): PrismSupplierQuoteVersion {
  return {
    versionNumber: version.versionNumber,
    amount: version.amount,
    inclusions: stringList(version.inclusions),
    paymentTerms: version.paymentTerms,
    notes: version.notes,
    outsideAcceptableRange: version.outsideAcceptableRange,
    savedAt: timestamp(version.createdAt),
  };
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

export function mapQuoteRequestTokenDetail({ request, event, quote }: QuoteRequestTokenDetail) {
  const hidden = isSupplierBidIdentityHidden(request);
  const briefing = event.briefings[0];
  return {
    request: mapSupplierQuoteRequestForSupplier(request),
    quote: quote ? mapSupplierQuoteForSupplier(quote) : null,
    eventId: event.id,
    eventName: hidden ? CONFIDENTIAL_EVENT_NAME : event.eventName,
    clientName: hidden ? null : event.clientName,
    eventDate: isoDate(event.eventDate),
    eventType: event.inquiry.eventType,
    guestCount: briefing?.guestCount ?? null,
    venueType: briefing?.venueType ?? null,
    serviceRequirements: Array.isArray(briefing?.serviceRequirements)
      ? briefing.serviceRequirements.filter((value): value is string => typeof value === 'string')
      : [],
  };
}
