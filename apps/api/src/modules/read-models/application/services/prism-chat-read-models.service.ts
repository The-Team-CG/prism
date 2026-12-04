import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import type {
  PrismChatComplianceRow,
  PrismChatCounts,
  PrismChatEventFacts,
  PrismChatGuestCounts,
  PrismChatPaymentRow,
  PrismChatProblemRow,
  PrismChatReadModel,
  PrismChatSupplierRow,
  PrismChatTaskRow,
} from '../../contracts/ports/prism-chat-read-model.port';

const ACTIVE_COORDINATOR_STATUSES = ['pending_acknowledgement', 'acknowledged', 'confirmed', 'checked_in'];
const ARRIVED_STATUSES = ['arrived', 'set_up_ready', 'done_leaving'];
const CLOSED_TASK_STATUSES = ['done', 'cancelled'];
const CLOSED_PROBLEM_STATUSES = ['resolved', 'closed', 'cancelled'];
const CLOSED_REQUEST_STATUSES = ['withdrawn', 'expired', 'cancelled'];
const MAX_EVENT_COORDINATORS = 50;

@Injectable()
export class PrismChatReadModelsService implements PrismChatReadModel {
  constructor(private readonly prisma: PrismaService) {}

  async findEvent(eventId: string): Promise<PrismChatEventFacts | null> {
    const event = await this.prisma.opsEvent.findUnique({
      where: { id: eventId },
      select: { id: true, eventName: true, eventDate: true, status: true, archived: true, proposalClientStatus: true, floorPlanStatus: true, inquiry: { select: { eventType: true } } },
    });
    if (!event) return null;
    const [briefing, assignments] = await Promise.all([
      this.prisma.opsBriefing.findFirst({ where: { eventId }, orderBy: { submittedAt: 'desc' }, select: { guestCount: true } }),
      this.prisma.opsCoordinatorAssignment.findMany({
        where: { eventId, status: { in: ACTIVE_COORDINATOR_STATUSES }, withdrawnAt: null, coordinatorId: { not: null } },
        select: { coordinatorId: true },
        take: MAX_EVENT_COORDINATORS,
      }),
    ]);
    return {
      id: event.id,
      eventName: event.eventName,
      eventType: event.inquiry?.eventType ?? 'Event',
      eventDate: event.eventDate,
      phase: event.status,
      archived: event.archived,
      guestCount: briefing?.guestCount || null,
      proposalStatus: event.proposalClientStatus,
      floorPlanStatus: event.floorPlanStatus,
      coordinatorIds: assignments.flatMap((assignment) => (assignment.coordinatorId ? [assignment.coordinatorId] : [])),
    };
  }

  async findSuppliers(eventId: string, limit: number): Promise<PrismChatSupplierRow[]> {
    const requests = await this.prisma.opsSupplierQuoteRequest.findMany({
      where: { eventId, status: { notIn: CLOSED_REQUEST_STATUSES } },
      select: {
        id: true, supplierId: true, supplierName: true, category: true, status: true, assignmentStatus: true, eventDayStatus: true, dueDate: true,
        schedule: { select: { ingressAt: true } },
      },
      orderBy: [{ category: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return requests.map((request) => ({
      id: request.id,
      supplierName: request.supplierName,
      category: request.category,
      status: request.status,
      booked: request.status === 'selected' && request.assignmentStatus === 'confirmed',
      awaitingQuote: request.status === 'open' && request.supplierId !== null,
      eventDayStatus: request.eventDayStatus,
      ingressAt: request.schedule?.ingressAt ?? null,
      quoteDueAt: request.dueDate,
    }));
  }

  findOpenTasks(eventId: string, limit: number): Promise<PrismChatTaskRow[]> {
    return this.prisma.opsEventDayTask.findMany({
      where: { eventId, status: { notIn: CLOSED_TASK_STATUSES } },
      select: { id: true, title: true, priority: true, assignedRole: true, dueAt: true },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  findOpenProblems(eventId: string, limit: number): Promise<PrismChatProblemRow[]> {
    return this.prisma.opsUrgentIssue.findMany({
      where: { eventId, status: { notIn: CLOSED_PROBLEM_STATUSES } },
      select: { id: true, title: true, severity: true, status: true, slaDueAt: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  findUnpaidPayments(eventId: string, limit: number): Promise<PrismChatPaymentRow[]> {
    return this.prisma.opsPaymentMilestone.findMany({
      where: { eventId, supersededAt: null, status: { not: 'paid' }, remainingBalance: { gt: 0 } },
      select: { id: true, label: true, amount: true, remainingBalance: true, dueDate: true },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  async findOpenCompliance(eventId: string, limit: number): Promise<PrismChatComplianceRow[]> {
    const latestRun = await this.prisma.opsComplianceRun.findFirst({ where: { eventId, status: 'completed' }, orderBy: { createdAt: 'desc' }, select: { id: true } });
    if (!latestRun) return [];
    return this.prisma.opsComplianceCheck.findMany({
      where: { runId: latestRun.id, status: 'open', evaluationStatus: 'not_satisfied' },
      select: { id: true, title: true, severity: true, phase: true },
      orderBy: [{ severity: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  async findGuests(eventId: string, now: Date): Promise<PrismChatGuestCounts> {
    const [briefing, checkedIn, lastHour] = await Promise.all([
      this.prisma.opsBriefing.findFirst({ where: { eventId }, orderBy: { submittedAt: 'desc' }, select: { guestCount: true } }),
      this.prisma.opsGuestCheckIn.count({ where: { eventId, status: 'checked_in' } }),
      this.prisma.opsGuestCheckIn.count({ where: { eventId, status: 'checked_in', checkedInAt: { gte: new Date(now.getTime() - 3_600_000) } } }),
    ]);
    return { expected: briefing?.guestCount || null, checkedIn, lastHour };
  }

  async findCounts(eventId: string): Promise<PrismChatCounts> {
    const booked = { eventId, status: 'selected', assignmentStatus: 'confirmed' };
    const [suppliersRequested, suppliersBooked, suppliersArrived, tasksOpen, tasksDone, payments] = await Promise.all([
      this.prisma.opsSupplierQuoteRequest.count({ where: { eventId, status: { notIn: CLOSED_REQUEST_STATUSES } } }),
      this.prisma.opsSupplierQuoteRequest.count({ where: booked }),
      this.prisma.opsSupplierQuoteRequest.count({ where: { ...booked, eventDayStatus: { in: ARRIVED_STATUSES } } }),
      this.prisma.opsEventDayTask.count({ where: { eventId, status: { notIn: CLOSED_TASK_STATUSES } } }),
      this.prisma.opsEventDayTask.count({ where: { eventId, status: 'done' } }),
      this.prisma.opsPaymentMilestone.aggregate({ where: { eventId, supersededAt: null }, _sum: { amount: true, remainingBalance: true } }),
    ]);
    const paymentsTotal = Math.max(0, Number(payments._sum.amount ?? 0));
    const paymentsLeft = Math.max(0, Number(payments._sum.remainingBalance ?? 0));
    return { suppliersRequested, suppliersBooked, suppliersArrived, tasksOpen, tasksDone, paymentsTotal, paymentsReceived: Math.max(0, paymentsTotal - paymentsLeft) };
  }
}
