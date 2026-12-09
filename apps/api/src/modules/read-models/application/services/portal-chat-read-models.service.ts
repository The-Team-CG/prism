import { Inject, Injectable } from '@nestjs/common';
import { resolveQuoteRequestStatus } from '@prism/contexts/commercial';
import { guestAccessCode } from '@prism/contexts/operations';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { PrismaService } from '@prism/kernel/database';
import { OpsUserRole } from '@prism/kernel/event-core';
import { supplierFacingAssignmentStatus } from '@prism/types';
import type {
  PortalChatEventRow,
  PortalChatGuestEvent,
  PortalChatInquiryRow,
  PortalChatPaymentRow,
  PortalChatReadModel,
  PortalChatSupplierRequestRow,
} from '../../contracts/ports/portal-chat-read-model.port';
import { EventReadModelQueries } from '../queries/event-read-models.queries';
import { supplierFacingEventRef } from './event-read-models.supplier-readiness';
import { GUEST_EVENT_PROJECTION_READER, type GuestEventProjectionReader } from '../../contracts/ports/guest-event-projection.port';

const CLIENT_VISIBLE_MILESTONE = { OR: [{ statementId: null }, { statement: { is: { sentAt: { not: null } } } }] };
const CLOSED_REQUEST_STATUSES = ['closed', 'withdrawn', 'cancelled'];

const normalizeAccessCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, '-');

@Injectable()
export class PortalChatReadModelsService implements PortalChatReadModel {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queries: EventReadModelQueries,
    private readonly policy: EventAccessPolicyService,
    @Inject(GUEST_EVENT_PROJECTION_READER) private readonly guestEvents: GuestEventProjectionReader,
  ) {}

  async clientInquiries(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatInquiryRow[]> {
    const email = actor.role === OpsUserRole.Client ? actor.email?.trim().toLowerCase() : undefined;
    if (!email) return [];
    const rows = await this.prisma.opsInquiry.findMany({
      where: { normalizedEmail: email, mergedInto: null, status: { not: 'accepted' } },
      select: {
        id: true, eventName: true, eventType: true, eventDate: true, createdAt: true, status: true,
        infoRequests: { where: { status: 'open' }, select: { id: true }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      eventName: row.eventName,
      eventType: row.eventType,
      eventDate: row.eventDate,
      sentAt: row.createdAt,
      state: row.status === 'declined' ? 'not_accepted' : 'waiting',
      waitingForClient: row.infoRequests.length > 0,
    }));
  }

  async clientEvents(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatEventRow[]> {
    const eventIds = await this.clientEventIds(actor);
    if (!eventIds.length) return [];
    const [events, bookedSuppliers] = await Promise.all([
      this.prisma.opsEvent.findMany({
        where: { id: { in: eventIds } },
        select: {
          id: true, eventName: true, eventDate: true, status: true, clientPortalStatus: true, proposalClientStatus: true, floorPlanStatus: true,
          inquiry: { select: { eventType: true, conformeSignedAt: true } },
        },
        orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
        take: limit,
      }),
      this.prisma.opsSupplierQuoteRequest.groupBy({
        by: ['eventId'],
        where: { eventId: { in: eventIds }, status: 'selected', assignmentStatus: { not: 'withdrawn' } },
        _count: { _all: true },
      }),
    ]);
    const booked = new Map(bookedSuppliers.map((row) => [row.eventId, row._count._all]));
    return events.map((event) => ({
      id: event.id,
      eventName: event.eventName,
      eventType: event.inquiry?.eventType ?? 'Event',
      eventDate: event.eventDate,
      stage: event.status,
      portal: event.clientPortalStatus === 'unlocked' ? 'unlocked' : 'limited',
      proposalStatus: event.proposalClientStatus,
      conformeSigned: Boolean(event.inquiry?.conformeSignedAt),
      floorPlanStatus: event.floorPlanStatus,
      confirmedSuppliers: booked.get(event.id) ?? 0,
    }));
  }

  async clientPayments(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatPaymentRow[]> {
    const eventIds = await this.clientEventIds(actor);
    if (!eventIds.length) return [];
    const [rows, events] = await Promise.all([
      this.prisma.opsPaymentMilestone.findMany({
        where: { eventId: { in: eventIds }, supersededAt: null, ...CLIENT_VISIBLE_MILESTONE },
        select: { id: true, eventId: true, label: true, amount: true, remainingBalance: true, dueDate: true, status: true },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        take: limit,
      }),
      this.prisma.opsEvent.findMany({ where: { id: { in: eventIds } }, select: { id: true, eventName: true, eventDate: true }, take: eventIds.length }),
    ]);
    const byId = new Map(events.map((event) => [event.id, event]));
    return rows.map((row) => ({
      id: row.id,
      eventId: row.eventId,
      eventName: byId.get(row.eventId)?.eventName ?? 'Your event',
      eventDate: byId.get(row.eventId)?.eventDate ?? null,
      label: row.label,
      amount: Number(row.amount),
      remainingBalance: Number(row.remainingBalance),
      dueDate: row.dueDate,
      status: row.status,
    }));
  }

  async supplierRequests(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatSupplierRequestRow[]> {
    if (actor.role !== OpsUserRole.Supplier) return [];
    const identity = actor.supplierId ? { id: actor.supplierId } : actor.email?.trim() ? { email: { equals: actor.email.trim(), mode: 'insensitive' as const } } : null;
    if (!identity) return [];
    const supplier = await this.prisma.opsSupplier.findFirst({ where: identity, select: { id: true } });
    if (!supplier) return [];
    const requests = await this.prisma.opsSupplierQuoteRequest.findMany({
      where: { supplierId: supplier.id, status: { notIn: CLOSED_REQUEST_STATUSES } },
      select: {
        id: true, eventId: true, category: true, status: true, dueDate: true, revisionNote: true, revisionDueAt: true, confidentialBid: true,
        assignmentStatus: true, readinessStatus: true, eventDayStatus: true,
        schedule: { select: { ingressAt: true, egressAt: true } },
        contractVersions: { select: { reviewStatus: true }, orderBy: { version: 'desc' }, take: 1 },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: limit,
    });
    const eventIds = [...new Set(requests.map((request) => request.eventId))];
    const events = eventIds.length
      ? await this.prisma.opsEvent.findMany({
        where: { id: { in: eventIds }, archived: false },
        select: { id: true, eventName: true, eventDate: true, clientName: true, clientPortalStatus: true, inquiry: { select: { eventType: true, email: true } } },
        take: eventIds.length,
      })
      : [];
    const visible = new Map(this.policy.filterEventsForActor(actor, events, { supplierEventIds: eventIds }).map((event) => [event.id, event]));
    return requests.flatMap((request) => {
      const owner = visible.get(request.eventId);
      if (!owner) return [];
      const current = resolveQuoteRequestStatus(request);
      const shown = supplierFacingEventRef(current, { eventName: owner.eventName, clientName: null, eventDate: owner.eventDate });
      return [{
        id: request.id,
        eventName: shown?.eventName ?? owner.eventName,
        eventType: owner.inquiry?.eventType ?? 'Event',
        eventDate: owner.eventDate,
        category: request.category,
        status: current.status,
        quoteDueAt: current.dueDate,
        assignmentStatus: supplierFacingAssignmentStatus({ status: current.status, assignmentStatus: request.assignmentStatus ?? 'pending_confirmation' }, owner.clientPortalStatus),
        readinessStatus: request.readinessStatus ?? 'not_requested',
        contractStatus: request.contractVersions[0]?.reviewStatus ?? null,
        eventDayStatus: request.eventDayStatus ?? 'not_started',
        ingressAt: request.schedule?.ingressAt ?? null,
        egressAt: request.schedule?.egressAt ?? null,
      }];
    }).sort((left, right) => left.eventDate.getTime() - right.eventDate.getTime());
  }

  async guestEvent(accessCode: string, now: Date): Promise<PortalChatGuestEvent | null> {
    const code = normalizeAccessCode(accessCode);
    const candidates = await this.guestEvents.listGuestAccessCandidates(false);
    const match = candidates.find((candidate) => guestAccessCode(candidate) === code);
    if (!match) return null;
    const [event, programme] = await Promise.all([this.guestEvents.findGuestEvent(match.id), this.guestEvents.findGuestProgramme(match.id, now)]);
    if (!event) return null;
    return {
      eventName: event.eventName,
      eventDate: event.eventDate,
      venue: event.confirmedArrival?.venue ?? null,
      startTime: event.confirmedArrival?.confirmedStartTime ?? null,
      segments: programme.segments.map((segment) => ({
        id: segment.id,
        title: segment.title,
        startsAt: new Date(segment.plannedStartAt),
        endsAt: new Date(segment.plannedEndAt),
        location: segment.location,
        status: segment.status,
      })),
    };
  }

  private async clientEventIds(actor: ResolvedEventOpsActor): Promise<string[]> {
    if (actor.role !== OpsUserRole.Client) return [];
    const page = await this.queries.visibleEvents(actor);
    return this.policy.filterEventsForActor(actor, page.items).map((event) => event.id);
  }
}
