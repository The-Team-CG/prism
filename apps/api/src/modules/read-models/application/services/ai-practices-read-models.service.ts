import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { SUPPLIER_PROBLEM_NOTE_KEY_PREFIX, riskLevelSchema, scopeChangeCategorySchema, type SupplierIncidentKind } from '@prism/types';
import type { AiPracticesReadModel, ChangeRequestAwaitingReview, EventRiskFacts, InquiryAwaitingReply, RepeatSupplierProblem } from '../../contracts/ports/ai-practices-read-model.port';

const PENDING = 'pending_human_approval';
const MAX_PENDING_SCANNED = 200;
const MAX_NOTES_PER_SUPPLIER = 50;
const MAX_SIGNAL_ROWS = 200;
const UPCOMING_EVENTS_SCANNED = 300;
const ROWS_PER_EVENT = 60;
const SERIOUS_SEVERITIES = ['high', 'critical'];
const CLOSED_EVENT_STATUSES = ['cancelled', 'completed', 'closed'];
const DAY_MS = 24 * 60 * 60 * 1000;
const LATE_PREFIX = 'supplier-ingress-late-note:';
const NO_SHOW_PREFIX = 'supplier-no-show-note:';

const INCIDENT_KEY_PREFIXES: Array<[string, SupplierIncidentKind]> = [
  [LATE_PREFIX, 'late'],
  [NO_SHOW_PREFIX, 'no_show'],
  ['supplier-withdraw-note:', 'withdrew'],
  ['supplier-contract-mismatch-note:', 'contract_mismatch'],
];

export type SupplierNoteRow = { id: string; supplierId: string; eventId: string | null; idempotencyKey: string | null; createdAt: Date };

function incidentKind(key: string | null): SupplierIncidentKind {
  return INCIDENT_KEY_PREFIXES.find(([prefix]) => key?.startsWith(prefix))?.[1] ?? 'pmcm_note';
}

const isProblemNote = (note: SupplierNoteRow) => note.idempotencyKey?.startsWith(SUPPLIER_PROBLEM_NOTE_KEY_PREFIX) ?? false;
const bookingAfter = (key: string | null, prefix: string) => (key?.startsWith(prefix) ? key.slice(prefix.length) : null);

type BookingRow = { eventId: string; supplierName: string; category: string; categoryId: string | null; assignmentStatus: string };

export function unreplacedWithdrawals(bookings: readonly BookingRow[]): Array<{ supplierName: string; category: string }> {
  const slot = (booking: BookingRow) => booking.categoryId ?? booking.category;
  const filled = new Set(bookings.filter((booking) => booking.assignmentStatus === 'confirmed').map(slot));
  return bookings
    .filter((booking) => booking.assignmentStatus === 'withdrawn' && !filled.has(slot(booking)))
    .map(({ supplierName, category }) => ({ supplierName, category }));
}

export function openSupplierIncidents(notes: readonly SupplierNoteRow[]): SupplierNoteRow[] {
  const lastReview = Math.max(0, ...notes.filter(isProblemNote).map((note) => note.createdAt.getTime()));
  const open = notes.filter((note) => !isProblemNote(note) && note.createdAt.getTime() > lastReview);
  const noShowBookings = new Set(open.flatMap((note) => bookingAfter(note.idempotencyKey, NO_SHOW_PREFIX) ?? []));
  return open
    .filter((note) => !noShowBookings.has(bookingAfter(note.idempotencyKey, LATE_PREFIX) ?? ''))
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id));
}

@Injectable()
export class AiPracticesReadModelsService implements AiPracticesReadModel {
  constructor(private readonly prisma: PrismaService) {}

  async findChangeRequestsAwaitingReview(input: { limit: number }): Promise<ChangeRequestAwaitingReview[]> {
    const requests = await this.prisma.opsScopeChangeRequest.findMany({
      where: { status: 'submitted', requestedByRole: 'client', event: { archived: false, status: { notIn: CLOSED_EVENT_STATUSES } } },
      select: { id: true, eventId: true, title: true, category: true, event: { select: { freezeStatus: true } } },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      take: input.limit,
    });
    if (requests.length === 0) return [];
    const eventIds = [...new Set(requests.map((request) => request.eventId))];
    const [bookings, milestones] = await Promise.all([
      this.prisma.opsSupplierQuoteRequest.findMany({
        where: { eventId: { in: eventIds }, assignmentStatus: 'confirmed' },
        select: { eventId: true, supplierName: true, category: true },
        orderBy: [{ category: 'asc' }, { id: 'asc' }],
        take: eventIds.length * ROWS_PER_EVENT,
      }),
      this.prisma.opsPaymentMilestone.findMany({
        where: { eventId: { in: eventIds }, remainingBalance: { gt: 0 }, status: { not: 'paid' }, supersededAt: null },
        select: { eventId: true, label: true, remainingBalance: true, dueDate: true },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        take: eventIds.length * ROWS_PER_EVENT,
      }),
    ]);
    return requests.flatMap((request) => {
      const category = scopeChangeCategorySchema.safeParse(request.category);
      if (!category.success) return [];
      return [{
        requestId: request.id,
        eventId: request.eventId,
        title: request.title,
        category: category.data,
        frozen: request.event.freezeStatus === 'frozen',
        bookedSuppliers: bookings.filter((row) => row.eventId === request.eventId).map(({ supplierName, category: supplierCategory }) => ({ supplierName, category: supplierCategory })),
        unpaidPayments: milestones.filter((row) => row.eventId === request.eventId).map((row) => ({ label: row.label, remaining: row.remainingBalance, dueDate: row.dueDate })),
      }];
    });
  }

  async findInquiriesAwaitingReply(input: { createdBefore: Date; createdAfter: Date; limit: number }): Promise<InquiryAwaitingReply[]> {
    const inquiries = await this.prisma.opsInquiry.findMany({
      where: { status: 'new', createdAt: { lte: input.createdBefore, gte: input.createdAfter } },
      select: { id: true, clientName: true, eventName: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: input.limit,
    });
    return inquiries.map((inquiry) => ({ inquiryId: inquiry.id, clientName: inquiry.clientName, eventName: inquiry.eventName, createdAt: inquiry.createdAt }));
  }

  async findInquiryAnsweredAt(inquiryId: string): Promise<Date | null> {
    const inquiry = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId }, select: { pendingAt: true, acceptedAt: true, declinedAt: true } });
    const answered = [inquiry?.pendingAt, inquiry?.acceptedAt, inquiry?.declinedAt].filter((at): at is Date => at instanceof Date);
    return answered.length ? new Date(Math.min(...answered.map((at) => at.getTime()))) : null;
  }

  async findNewInquiryEmail(inquiryId: string): Promise<string | null> {
    const inquiry = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId }, select: { status: true, email: true } });
    return inquiry?.status === 'new' ? inquiry.email.trim() || null : null;
  }

  async findEventRiskFacts(input: { now: Date; limit: number; pendingFeature: string }): Promise<EventRiskFacts[]> {
    const upcoming = await this.prisma.opsEvent.findMany({
      where: { archived: false, status: { notIn: CLOSED_EVENT_STATUSES }, eventDate: { gte: new Date(input.now.getTime() - DAY_MS) } },
      select: { id: true, eventName: true, eventDate: true },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
      take: UPCOMING_EVENTS_SCANNED,
    });
    if (upcoming.length === 0) return [];
    const upcomingIds = upcoming.map((event) => event.id);
    const [signalled, pending] = await Promise.all([
      this.eventsWithRiskSignals(input.now, upcomingIds),
      this.prisma.opsAiApprovalRecord.findMany({
        where: { featureName: input.pendingFeature, status: PENDING, eventId: { in: upcomingIds }, expiresAt: { gt: input.now } },
        select: { eventId: true },
        take: MAX_PENDING_SCANNED,
      }),
    ]);
    const waiting = new Set(pending.map((record) => record.eventId));
    const open = upcoming.filter((event) => signalled.has(event.id) && !waiting.has(event.id)).slice(0, input.limit);
    if (open.length === 0) return [];
    const ids = open.map((event) => event.id);
    const rowsFor = ids.length * ROWS_PER_EVENT;
    const [bookings, milestones, risks, assessments] = await Promise.all([
      this.prisma.opsSupplierQuoteRequest.findMany({
        where: { eventId: { in: ids }, assignmentStatus: { in: ['withdrawn', 'confirmed'] } },
        select: { eventId: true, supplierName: true, category: true, categoryId: true, assignmentStatus: true },
        take: rowsFor,
      }),
      this.prisma.opsPaymentMilestone.findMany({
        where: { eventId: { in: ids }, dueDate: { lt: input.now }, remainingBalance: { gt: 0 }, status: { not: 'paid' }, supersededAt: null },
        select: { eventId: true, label: true, remainingBalance: true, dueDate: true },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        take: rowsFor,
      }),
      this.prisma.opsComplianceRisk.findMany({ where: { eventId: { in: ids }, status: 'open' }, select: { eventId: true, severity: true }, take: rowsFor }),
      this.prisma.opsEventRiskAssessment.findMany({ where: { eventId: { in: ids } }, select: { eventId: true, level: true, revision: true } }),
    ]);
    return open.map((event) => {
      const assessment = assessments.find((row) => row.eventId === event.id);
      const level = riskLevelSchema.safeParse(assessment?.level);
      return {
        eventId: event.id,
        eventName: event.eventName,
        eventDate: event.eventDate,
        assessment: assessment && level.success ? { level: level.data, revision: assessment.revision } : null,
        openRiskSeverities: risks.filter((risk) => risk.eventId === event.id).map((risk) => risk.severity),
        unreplacedWithdrawals: unreplacedWithdrawals(bookings.filter((booking) => booking.eventId === event.id)),
        overduePayments: milestones.filter((row) => row.eventId === event.id).map((row) => ({ label: row.label, remaining: row.remainingBalance, dueDate: row.dueDate })),
      };
    });
  }

  private async eventsWithRiskSignals(now: Date, eventIds: string[]): Promise<Set<string>> {
    const inEvents = { eventId: { in: eventIds } };
    const [withdrawn, overdue, serious] = await Promise.all([
      this.prisma.opsSupplierQuoteRequest.findMany({ where: { ...inEvents, assignmentStatus: 'withdrawn' }, distinct: ['eventId'], select: { eventId: true }, take: eventIds.length }),
      this.prisma.opsPaymentMilestone.findMany({ where: { eventId: { in: eventIds }, dueDate: { lt: now }, remainingBalance: { gt: 0 }, status: { not: 'paid' }, supersededAt: null }, distinct: ['eventId'], select: { eventId: true }, take: eventIds.length }),
      this.prisma.opsComplianceRisk.findMany({ where: { ...inEvents, status: 'open', severity: { in: SERIOUS_SEVERITIES } }, distinct: ['eventId'], select: { eventId: true }, take: eventIds.length }),
    ]);
    return new Set([...withdrawn, ...overdue, ...serious].map((row) => row.eventId));
  }

  async findRepeatSupplierProblems(input: { since: Date; now: Date; threshold: number; limit: number; pendingFeature: string }): Promise<RepeatSupplierProblem[]> {
    const groups = await this.prisma.opsSupplierReliabilityNote.groupBy({
      by: ['supplierId'],
      where: { createdAt: { gte: input.since }, OR: [{ idempotencyKey: null }, { NOT: { idempotencyKey: { startsWith: SUPPLIER_PROBLEM_NOTE_KEY_PREFIX } } }] },
      having: { id: { _count: { gte: input.threshold } } },
      orderBy: { supplierId: 'asc' },
      take: input.limit,
    });
    if (groups.length === 0) return [];
    const supplierIds = groups.map((group) => group.supplierId);
    const [notes, suppliers, pending] = await Promise.all([
      this.prisma.opsSupplierReliabilityNote.findMany({
        where: { supplierId: { in: supplierIds }, createdAt: { gte: input.since } },
        select: { id: true, supplierId: true, eventId: true, idempotencyKey: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: supplierIds.length * MAX_NOTES_PER_SUPPLIER,
      }),
      this.prisma.opsSupplier.findMany({ where: { id: { in: supplierIds } }, select: { id: true, name: true, category: { select: { name: true } } } }),
      this.prisma.opsAiApprovalRecord.findMany({
        where: { featureName: input.pendingFeature, status: PENDING, expiresAt: { gt: input.now } },
        select: { reviewPayload: true },
        take: MAX_PENDING_SCANNED,
      }),
    ]);
    const waiting = new Set(pending.flatMap((record) => {
      const payload = record.reviewPayload as Record<string, unknown> | null;
      return typeof payload?.supplierId === 'string' ? [payload.supplierId] : [];
    }));
    const eventIds = [...new Set(notes.flatMap((note) => (note.eventId ? [note.eventId] : [])))];
    const events = eventIds.length
      ? await this.prisma.opsEvent.findMany({ where: { id: { in: eventIds } }, select: { id: true, eventName: true } })
      : [];
    const eventNames = new Map(events.map((event) => [event.id, event.eventName]));
    return suppliers.flatMap((supplier) => {
      if (waiting.has(supplier.id)) return [];
      const incidents = openSupplierIncidents(notes.filter((note) => note.supplierId === supplier.id));
      if (incidents.length < input.threshold) return [];
      return [{
        supplierId: supplier.id,
        supplierName: supplier.name,
        category: supplier.category.name,
        count: incidents.length,
        latestNoteId: incidents[0].id,
        incidents: incidents.map((note) => ({ kind: incidentKind(note.idempotencyKey), eventName: note.eventId ? eventNames.get(note.eventId) ?? null : null, at: note.createdAt.toISOString() })),
      }];
    });
  }
}
