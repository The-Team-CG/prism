import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type OpsPaymentMilestone, type OpsPaymentRecord } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import { AuditActionType, AuditCategory, WorkflowCommandService } from '@prism/kernel/event-core';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, eventSectionAction, writeNotification } from '@prism/contexts/platform-ops';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import type { PrismPaymentReminder, RecordPaymentInput } from '@prism/types';
import { nextPaymentMilestoneStatus } from '../../domain/payment-terms.policy';
import { lockPaymentMilestone, paymentStatus, recordReceiptForPayment } from './payment-ledger.store';
import type { BillingActor } from '../../contracts/billing-operations.types';
import type { PaymentStatusReader } from '../../contracts/payment-status-reader.port';
import { addDays, auditMetadata, isoDate, parseDate, requireBillingActor } from './billing-operations.utils';
import { mapPaymentMilestone, mapPaymentRecord } from './billing-operations.mappers';
import { parsePaymentReminderDays, reachedReminderThreshold } from '../../domain/payment-reminder.policy';

const MAX_OVERDUE_REMINDERS_PER_SWEEP = 200;

function paymentReplay(milestone: OpsPaymentMilestone, history: OpsPaymentRecord[]) {
  const amountPaid = milestone.creditApplied + history.reduce((sum, record) => sum + record.amountReceived, 0);
  const remainingBalance = Math.max(0, milestone.amount - amountPaid);
  return {
    payment: {
      ...milestone,
      amountPaid,
      remainingBalance,
      status: remainingBalance === 0 ? 'paid' : amountPaid > 0 ? 'partially_paid' : 'pending',
    },
    history,
  };
}

function isDuplicatePayment(record: OpsPaymentRecord, input: RecordPaymentInput, paymentDate: Date) {
  return record.referenceNumber === (input.referenceNumber?.trim() ?? '')
    && record.amountReceived === input.amountReceived
    && isoDate(record.paymentDate) === isoDate(paymentDate)
    && record.paymentMethod === input.paymentMethod;
}

function assertPaymentWithinBalance(milestone: OpsPaymentMilestone, history: OpsPaymentRecord[], input: RecordPaymentInput) {
  const currentPaid = milestone.creditApplied + history.reduce((sum, record) => sum + record.amountReceived, 0);
  if (currentPaid + input.amountReceived > milestone.amount) {
    throw new BadRequestException('Payment record exceeds remaining milestone balance');
  }
}

function assertPositivePayment(amount: number) {
  if (amount <= 0) throw new BadRequestException('Amount received must be greater than zero');
}

@Injectable()
export class PaymentOperationsService implements PaymentStatusReader {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notificationOutboxWriter: NotificationOutboxWriter,
    private readonly workflowCommandService: WorkflowCommandService,
  ) {}

  async runPaymentRiskSweep() {
    const now = new Date();
    const threshold = addDays(now, 2);
    const events = await this.prisma.opsEvent.findMany({
      where: {
        archived: false,
        eventDate: {
          gte: now,
          lte: threshold,
        },
      },
      select: { id: true, eventName: true },
    });

    const eventIds = events.map((event) => event.id);
    const milestones = eventIds.length === 0
      ? []
      : await this.prisma.opsPaymentMilestone.findMany({
          where: { eventId: { in: eventIds }, supersededAt: null },
          orderBy: [{ eventId: 'asc' }, { dueDate: 'asc' }, { id: 'asc' }],
        });
    const milestonesByEventId = new Map<string, OpsPaymentMilestone[]>();
    for (const milestone of milestones) {
      const eventMilestones = milestonesByEventId.get(milestone.eventId) ?? [];
      eventMilestones.push(milestone);
      milestonesByEventId.set(milestone.eventId, eventMilestones);
    }

    for (const event of events) { // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: two-day payment risk window.
      const balance = (milestonesByEventId.get(event.id) ?? []).find((milestone) =>
        milestone.label.toLowerCase().includes('balance'),
      );
      if (!balance || balance.status === 'paid' || balance.remainingBalance <= 0 || balance.status === 'at_risk') {
        continue;
      }

      await this.workflowCommandService.execute<{ count: number }>({
        name: 'mark_payment_at_risk',
        eventId: event.id,
        sideEffectMode: 'same_tx',
        write: (transactionContext) =>
          (transactionContext?.prisma ?? this.prisma).opsPaymentMilestone.updateMany({
            where: {
              id: balance.id,
              eventId: event.id,
              status: { notIn: ['paid', 'at_risk'] },
              remainingBalance: { gt: 0 },
              supersededAt: null,
            },
            data: { status: 'at_risk' },
          }),
        sideEffects: async ({ count }, transactionContext?: PrismTransactionContext) => {
          if (count === 0) return;
          await writeAudit(this.auditWriter, event.id, 'System', `Payment at risk for ${event.eventName}`, {
            category: AuditCategory.Finance,
            actionType: AuditActionType.Update,
            affectedType: 'payment_milestone',
            affectedId: balance.id,
            affectedLabel: balance.label,
            severity: 'warning',
          }, transactionContext);
          // "At risk" is PMCM's flag, so PMCM sees it in the app. The client already has the due-date reminders.
          await writeNotification(this.notificationOutboxWriter, event.id, 'PMCM Admin', `Payment at risk: the ${balance.label} for ${event.eventName} is still unpaid close to the event`, 'in_app', {
            idempotencyKey: `payment-risk-alert:${balance.id}`, action: eventSectionAction(event.id, 'billing'),
          }, transactionContext);
        },
      });
    }

    await this.enqueueOverdueReminders(now);
    await this.enqueueUpcomingReminders(now);
  }

  /** FR-92: queue-only advance reminders at the configured day thresholds, one per milestone and threshold. */
  private async enqueueUpcomingReminders(now: Date) {
    const daysBefore = parsePaymentReminderDays(process.env.PAYMENT_REMINDER_DAYS_BEFORE);
    const horizon = addDays(now, Math.max(...daysBefore));
    const upcoming = await this.prisma.opsPaymentMilestone.findMany({
      where: { dueDate: { gte: now, lte: horizon }, remainingBalance: { gt: 0 }, status: { not: 'paid' }, supersededAt: null },
      select: { id: true, eventId: true, label: true, dueDate: true, remainingBalance: true },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take: MAX_OVERDUE_REMINDERS_PER_SWEEP,
    });
    if (upcoming.length === 0) return;
    const activeEvents = await this.prisma.opsEvent.findMany({
      where: { id: { in: [...new Set(upcoming.map((milestone) => milestone.eventId))] }, archived: false },
      select: { id: true, eventName: true },
    });
    const eventById = new Map(activeEvents.map((event) => [event.id, event]));
    for (const milestone of upcoming) { // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by MAX_OVERDUE_REMINDERS_PER_SWEEP.
      const event = eventById.get(milestone.eventId);
      const threshold = reachedReminderThreshold(milestone.dueDate, now, daysBefore);
      if (!event || threshold === null) continue;
      // Written the way the portals show money and dates: "₱626,080" and "Dec 4, 2026".
      const amount = `₱${Math.round(milestone.remainingBalance).toLocaleString('en-PH')}`;
      const due = milestone.dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
      await writeNotification(this.notificationOutboxWriter, event.id, 'Client', `${milestone.label} of ${amount} for ${event.eventName} is due ${due}.`, undefined, {
        idempotencyKey: `payment-upcoming-reminder:${milestone.id}:${threshold}`, action: eventSectionAction(event.id, 'billing'),
      });
    }
  }

  /**
   * Overdue milestones (due date passed, balance still owed) get one queue-only client reminder per milestone.
   * The outbox upserts on the idempotency key, so repeated sweeps never duplicate a reminder row.
   */
  private async enqueueOverdueReminders(now: Date) {
    const overdue = await this.prisma.opsPaymentMilestone.findMany({
      where: { dueDate: { lt: now }, remainingBalance: { gt: 0 }, status: { not: 'paid' }, supersededAt: null },
      select: { id: true, eventId: true, label: true },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take: MAX_OVERDUE_REMINDERS_PER_SWEEP,
    });
    if (overdue.length === 0) return;

    const eventIds = [...new Set(overdue.map((milestone) => milestone.eventId))];
    const activeEvents = await this.prisma.opsEvent.findMany({
      where: { id: { in: eventIds }, archived: false },
      select: { id: true, eventName: true },
    });
    const eventById = new Map(activeEvents.map((event) => [event.id, event]));

    for (const milestone of overdue) { // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by MAX_OVERDUE_REMINDERS_PER_SWEEP.
      const event = eventById.get(milestone.eventId);
      if (!event) continue;
      await writeNotification(this.notificationOutboxWriter, event.id, 'Client', `Payment overdue: ${milestone.label} for ${event.eventName}`, undefined, {
        idempotencyKey: `payment-overdue-reminder:${milestone.id}`, action: eventSectionAction(event.id, 'billing'),
      });
    }
  }

  /**
   * PMCM reminds the client about one payment still owed. One reminder per payment per Philippine day: a second the same
   * day sends nothing. The reminder is written to the audit log, which is the payment's history.
   */
  async remindClient(eventId: string, milestoneId: string, actor: BillingActor, now = new Date()): Promise<PrismPaymentReminder> {
    actor = requireBillingActor(actor);
    const milestone = await this.prisma.opsPaymentMilestone.findFirst({ where: { id: milestoneId, eventId, supersededAt: null }, select: { id: true, label: true, dueDate: true, remainingBalance: true } });
    if (!milestone) throw new NotFoundException('Payment milestone not found');
    if (milestone.remainingBalance <= 0) throw new BadRequestException('This payment is already paid');
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId }, select: { eventName: true } });
    if (!event) throw new NotFoundException('Event not found');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(now);
    const sentToday = await this.prisma.opsAuditLog.findFirst({
      where: { eventId, affectedType: 'payment_milestone', affectedId: milestoneId, action: { startsWith: 'Reminded the client' }, createdAt: { gte: new Date(`${today}T00:00:00+08:00`) } },
      select: { id: true },
    });
    if (sentToday) return { milestoneId, remindedOn: today, alreadySentToday: true };
    const due = milestone.dueDate.toISOString().slice(0, 10);
    const late = milestone.dueDate.getTime() < now.getTime();
    await this.prisma.$transaction(async (tx) => {
      const context = { prisma: tx, actorId: actor.id, correlationId: `payment-reminder:${milestoneId}:${today}` };
      await writeNotification(this.notificationOutboxWriter, eventId, 'Client',
        `Reminder from PMCM: ₱${milestone.remainingBalance.toLocaleString('en-PH')} for ${milestone.label} on ${event.eventName} ${late ? 'was' : 'is'} due ${due}. Open your billing page for how to pay, or tell PMCM if you already paid.`,
        undefined, { idempotencyKey: `payment-manual-reminder:${milestoneId}:${today}`, action: eventSectionAction(eventId, 'billing') }, context);
      await writeAudit(this.auditWriter, eventId, actor.name, `Reminded the client about ${milestone.label}`, {
        actorRole: actor.role, actorEmail: actor.email, category: AuditCategory.Finance, actionType: AuditActionType.General,
        affectedType: 'payment_milestone', affectedId: milestoneId, affectedLabel: milestone.label,
        metadata: auditMetadata(actor, { remainingBalance: milestone.remainingBalance, dueDate: due }),
      }, context);
    });
    return { milestoneId, remindedOn: today, alreadySentToday: false };
  }

  async markPayment(eventId: string, milestoneId: string, status: string, actor: BillingActor) {
    actor = requireBillingActor(actor);
    let milestone: OpsPaymentMilestone | null = null;
    return this.workflowCommandService.execute<OpsPaymentMilestone, ReturnType<typeof mapPaymentMilestone>>({
      name: 'mark_payment',
      eventId,
      validateState: async () => {
        await this.requireEvent(eventId);
        milestone = await this.prisma.opsPaymentMilestone.findUnique({ where: { id: milestoneId } });
        if (!milestone || milestone.eventId !== eventId) throw new NotFoundException('Payment milestone not found');
        if (milestone.supersededAt) throw new BadRequestException('A superseded milestone cannot be changed');
        status = nextPaymentMilestoneStatus({ current: milestone.status, amountPaid: milestone.amountPaid, amount: milestone.amount, requested: status });
      },
      write: async () => {
        const changed = await this.prisma.opsPaymentMilestone.updateMany({ where: { id: milestoneId, eventId, supersededAt: null }, data: { status } });
        if (changed.count !== 1) throw new BadRequestException('A superseded milestone cannot be changed');
        const saved = await this.prisma.opsPaymentMilestone.findUnique({ where: { id: milestoneId } });
        if (!saved) throw new NotFoundException('Payment milestone not found');
        return saved;
      },
      // A PMCM admin made this change, so it is audited and nobody is notified of it.
      sideEffects: async (payment) => {
        await writeAudit(this.auditWriter, eventId, actor.name, `Marked ${payment.label} as ${status}`, {
          actorRole: actor.role,
          actorEmail: actor.email,
          category: AuditCategory.Finance,
          actionType: AuditActionType.Update,
          affectedType: 'payment_milestone',
          affectedId: payment.id,
          affectedLabel: payment.label,
          metadata: auditMetadata(actor),
        });
      },
      project: (payment) => mapPaymentMilestone(payment),
    });
  }

  async recordPayment(
    eventId: string,
    milestoneId: string,
    input: RecordPaymentInput,
    actor: BillingActor,
  ) {
    actor = requireBillingActor(actor);
    let milestone: OpsPaymentMilestone | null = null;
    let paymentDate: Date | null = null;
    let paymentPayloadHash = '';
    let duplicateReplay: { payment: OpsPaymentMilestone; history: OpsPaymentRecord[] } | null = null;

    return this.workflowCommandService.execute<
      { payment: OpsPaymentMilestone; history: OpsPaymentRecord[] },
      ReturnType<typeof mapPaymentMilestone>
    >({
      name: 'record_payment',
      eventId,
      validateState: async () => {
        await this.requireEvent(eventId);

        milestone = await this.prisma.opsPaymentMilestone.findUnique({ where: { id: milestoneId } });
        if (!milestone || milestone.eventId !== eventId) {
          throw new NotFoundException('Payment milestone not found');
        }
        if (milestone.supersededAt) throw new BadRequestException('A superseded milestone cannot receive a payment');

        assertPositivePayment(input.amountReceived);

        paymentDate = parseDate(input.paymentDate);
        paymentPayloadHash = createHash('sha256').update(JSON.stringify({ eventId, milestoneId, ...input })).digest('hex');
      },
      write: async () => {
        const recordedPaymentDate = paymentDate ?? parseDate(input.paymentDate);
        paymentDate = recordedPaymentDate;

        return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          const lockedMilestone = await lockPaymentMilestone(tx, milestoneId);
          if (!lockedMilestone || lockedMilestone.eventId !== eventId) throw new NotFoundException('Payment milestone not found');
          if (lockedMilestone.supersededAt) throw new BadRequestException('A superseded milestone cannot receive a payment');
          milestone = lockedMilestone;
          const history = await tx.opsPaymentRecord.findMany({ where: { milestoneId }, orderBy: { paymentDate: 'asc' } });
          const keyedRecord = input.idempotencyKey ? await tx.opsPaymentRecord.findUnique({ where: { idempotencyKey: input.idempotencyKey } }) : null;
          if (keyedRecord) {
            if (keyedRecord.payloadHash && keyedRecord.payloadHash !== paymentPayloadHash) throw new BadRequestException('Payment idempotency key was reused for different content');
            duplicateReplay = paymentReplay(lockedMilestone, history);
            return duplicateReplay;
          }
          const duplicateRecord = input.referenceNumber?.trim() ? history.find((record) => isDuplicatePayment(record, input, recordedPaymentDate)) : undefined;
          if (duplicateRecord) {
            duplicateReplay = paymentReplay(lockedMilestone, history);
            return duplicateReplay;
          }
          assertPaymentWithinBalance(lockedMilestone, history, input);
          // Recording against a milestone records the money that arrived and applies all of it in one step.
          const receipt = await recordReceiptForPayment(tx, {
            eventId,
            amount: input.amountReceived,
            receivedDate: recordedPaymentDate,
            method: input.paymentMethod,
            referenceNumber: input.referenceNumber,
            recordedBy: actor.name,
            recordedById: actor.id,
          });
          await tx.opsPaymentRecord.create({
            data: {
              id: `payrec_${randomUUID()}`,
              eventId,
              milestoneId,
              amountReceived: input.amountReceived,
              paymentDate: recordedPaymentDate,
              paymentMethod: input.paymentMethod,
              referenceNumber: input.referenceNumber ?? '',
              receiptId: receipt.id,
              recordedBy: actor.name,
              idempotencyKey: input.idempotencyKey ?? null,
              payloadHash: paymentPayloadHash,
            },
          });

          const updatedHistory = await tx.opsPaymentRecord.findMany({
            where: { milestoneId },
            orderBy: { paymentDate: 'asc' },
          });
          const amountPaid = lockedMilestone.creditApplied + updatedHistory.reduce((sum, record) => sum + record.amountReceived, 0);
          const remainingBalance = Math.max(0, lockedMilestone.amount - amountPaid);
          const nextStatus = paymentStatus(amountPaid, lockedMilestone.amount);
          const payment = await tx.opsPaymentMilestone.update({
            where: { id: milestoneId },
            data: { amountPaid, remainingBalance, status: nextStatus },
          });

          return { payment, history: updatedHistory };
        });
      },
      sideEffects: async ({ payment }) => {
        if (duplicateReplay) return;
        await writeAudit(this.auditWriter, eventId, actor.name, `Recorded ${input.paymentMethod} payment for ${payment.label}`, {
          actorRole: actor.role,
          actorEmail: actor.email,
          category: AuditCategory.Finance,
          actionType: AuditActionType.Create,
          affectedType: 'payment_milestone',
          affectedId: milestoneId,
          affectedLabel: payment.label,
          metadata: auditMetadata(actor, {
            amountReceived: input.amountReceived,
            referenceNumber: input.referenceNumber ?? '',
          }),
        });
      },
      project: ({ payment, history }) => mapPaymentMilestone(payment, history),
    });
  }

  async getPaymentStatusForEvent(eventId: string) {
    await this.requireEvent(eventId);
    const [milestones, records] = await Promise.all([
      this.prisma.opsPaymentMilestone.findMany({ where: { eventId, supersededAt: null }, orderBy: { createdAt: 'asc' } }),
      this.prisma.opsPaymentRecord.findMany({ where: { eventId }, orderBy: { recordedAt: 'desc' } }),
    ]);

    const mappedMilestones = milestones.map((payment) =>
      mapPaymentMilestone(
        payment,
        records.filter((record) => record.milestoneId === payment.id),
      ),
    );

    return {
      eventId,
      milestones: mappedMilestones,
      paymentRecords: records.map((record) => mapPaymentRecord(record)),
      counts: {
        paid: mappedMilestones.filter((payment) => payment.status === 'paid').length,
        pending: mappedMilestones.filter((payment) => payment.status !== 'paid').length,
        atRisk: mappedMilestones.filter((payment) => payment.status === 'at_risk').length,
      },
    };
  }

  private async requireEvent(eventId: string) {
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }
}
