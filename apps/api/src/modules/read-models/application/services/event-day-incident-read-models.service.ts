import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import type {
  EventDayCoordinatorContact,
  EventDayIncidentReadModel,
  LateSupplierBooking,
} from '../../contracts/ports/event-day-incident-read-model.port';

const ACTIVE_COORDINATOR_STATUSES = ['pending_acknowledgement', 'acknowledged', 'confirmed', 'checked_in'];
const MAX_EVENT_COORDINATORS = 50;
const NOT_ARRIVED_STATUSES = ['not_started', 'late'];
const LATE_REQUEST_SELECT = {
  id: true,
  eventId: true,
  supplierName: true,
  category: true,
  eventDayStatus: true,
  eventDayStatusAt: true,
  supplier: { select: { contactName: true, phone: true } },
} as const;

@Injectable()
export class EventDayIncidentReadModelsService implements EventDayIncidentReadModel {
  constructor(private readonly prisma: PrismaService) {}

  async findLateSupplierBookings(input: { lateSince: Date; missedBefore: Date; limit: number }): Promise<LateSupplierBooking[]> {
    const booked = { status: 'selected', assignmentStatus: 'confirmed' };
    const [markedLate, missed] = await Promise.all([
      this.prisma.opsSupplierQuoteRequest.findMany({
        where: { ...booked, eventDayStatus: 'late', eventDayStatusAt: { gte: input.lateSince } },
        select: LATE_REQUEST_SELECT,
        orderBy: [{ eventDayStatusAt: 'asc' }, { id: 'asc' }],
        take: input.limit,
      }),
      this.prisma.opsSupplierSchedule.findMany({
        where: { ingressAt: { gte: input.lateSince, lt: input.missedBefore }, request: { ...booked, eventDayStatus: { in: NOT_ARRIVED_STATUSES } } },
        select: { request: { select: LATE_REQUEST_SELECT } },
        orderBy: [{ ingressAt: 'asc' }, { requestId: 'asc' }],
        take: input.limit,
      }),
    ]);
    const requests = [...new Map([...markedLate, ...missed.map((schedule) => schedule.request)].map((request) => [request.id, request])).values()].slice(0, input.limit);
    if (requests.length === 0) return [];
    const [schedules, events] = await Promise.all([
      this.prisma.opsSupplierSchedule.findMany({ where: { requestId: { in: requests.map((request) => request.id) } }, select: { requestId: true, ingressAt: true } }),
      this.prisma.opsEvent.findMany({ where: { id: { in: [...new Set(requests.map((request) => request.eventId))] }, archived: false }, select: { id: true, eventName: true } }),
    ]);
    const ingressByRequest = new Map(schedules.map((schedule) => [schedule.requestId, schedule.ingressAt]));
    const eventNames = new Map(events.map((event) => [event.id, event.eventName]));
    return requests.flatMap((request) => {
      const ingressAt = ingressByRequest.get(request.id);
      const eventName = eventNames.get(request.eventId);
      if (!ingressAt || !eventName) return [];
      return [{
        requestId: request.id,
        eventId: request.eventId,
        eventName,
        supplierName: request.supplierName,
        category: request.category,
        ingressAt,
        lateSince: request.eventDayStatus === 'late' && request.eventDayStatusAt ? request.eventDayStatusAt : ingressAt,
        contactName: request.supplier?.contactName.trim() ?? '',
        phone: request.supplier?.phone.trim() ?? '',
      }];
    });
  }

  async findSupplierBookingStatus(requestId: string) {
    const request = await this.prisma.opsSupplierQuoteRequest.findUnique({ where: { id: requestId }, select: { eventDayStatus: true, eventDayStatusAt: true } });
    return request ? { eventDayStatus: request.eventDayStatus, eventDayStatusAt: request.eventDayStatusAt } : null;
  }

  async findEventCoordinatorContacts(eventId: string): Promise<EventDayCoordinatorContact[]> {
    const assignments = await this.prisma.opsCoordinatorAssignment.findMany({
      where: { eventId, status: { in: ACTIVE_COORDINATOR_STATUSES }, withdrawnAt: null, coordinatorId: { not: null } },
      select: { coordinatorName: true, coordinator: { select: { email: true, active: true } } },
      take: MAX_EVENT_COORDINATORS,
    });
    const contacts = new Map<string, EventDayCoordinatorContact>();
    for (const assignment of assignments) {
      const email = assignment.coordinator?.active ? assignment.coordinator.email.trim().toLowerCase() : '';
      if (email && !contacts.has(email)) contacts.set(email, { name: assignment.coordinatorName, email });
    }
    return [...contacts.values()];
  }
}
