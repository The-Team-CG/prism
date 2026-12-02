import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OpsEventDecision, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService, toPrismaJson } from '@prism/kernel/database';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import {
  AuditActionType,
  AuditCategory,
  OpsUserRole,
} from '@prism/kernel/event-core';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, writeNotification } from '@prism/contexts/platform-ops';
import { CANCELLATION_FEE_POLICY, cancellationFeeBounds, derivePrismLifecycleStage, isBeforePrismEventDay, type EventDecisionInput, type PrismCancellationSummary, type PrismVenueConfirmationTask, type ResolveVenueConfirmationInput } from '@prism/types';
import { COMMERCIAL_FACTS_READER, type CommercialFactsReader } from '@prism/contexts/read-models/commercial-facts-reader';
import { STAFFING_COMMANDS, type StaffingCommands } from '@prism/contexts/operations';
import { CONFIRMED_CANCELLATION_FEE_WRITER, type ConfirmedCancellationFeeWriter, EVENT_DECISION_SUPPLIER_OWNER, type EventDecisionSupplierOwner } from '@prism/contexts/commercial';
import { moveFileRequestDueDates } from '../files/file-request-due-dates';

const DATE_TO_BE_CONFIRMED = 'date_to_be_confirmed';
/** "postponed" is the status the older rule left on a postponed event; a postponement now keeps the status. */
const PAUSED_STATUSES = new Set([DATE_TO_BE_CONFIRMED, 'postponed']);
const TERMINAL_STATUSES = new Set(['cancelled', 'archived']);

function longDate(dateKey: string) {
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${dateKey}T00:00:00.000Z`));
}

/** What a supplier kept on a rescheduled event is told: the new date, or that the date is to be confirmed. */
export function rescheduleSupplierNotice(eventName: string, newEventDate: string | null) {
  if (!newEventDate) return `${eventName} is on hold: the event date is to be confirmed. PMCM will message you once the new date is set.`;
  return `${eventName} has moved to ${longDate(newEventDate)}. PMCM will confirm any change to your schedule for the new date.`;
}

/** What the client is told about a decision on their event, in plain words. The internal reason is not included. */
export function eventDecisionClientNotice(eventName: string, decision: EventDecisionInput['decision'], newEventDate: string | null) {
  if (decision === 'cancelled') return `${eventName} has been cancelled. PMCM will contact you about the next steps.`;
  if (decision === 'postponed' && newEventDate) return `${eventName} has moved to ${longDate(newEventDate)}. PMCM is confirming the venue for the new date.`;
  return `${eventName} is on hold while the new date is confirmed. PMCM will tell you once the date is set.`;
}

@Injectable()
export class EventDecisionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EventAccessPolicyService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notificationWriter: NotificationOutboxWriter,
    @Inject(STAFFING_COMMANDS) private readonly staffingCommands: StaffingCommands,
    @Inject(EVENT_DECISION_SUPPLIER_OWNER) private readonly supplierDecisionOwner: EventDecisionSupplierOwner,
    @Inject(CONFIRMED_CANCELLATION_FEE_WRITER) private readonly cancellationFeeWriter: ConfirmedCancellationFeeWriter,
    @Inject(COMMERCIAL_FACTS_READER) private readonly commercialFacts: CommercialFactsReader,
  ) {}

  async venueConfirmations(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismVenueConfirmationTask[]> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'venue confirmations', eventId);
    // QUERY_AUDIT_ALLOW_UNBOUNDED: one row per postponement of a single event.
    const rows = await this.prisma.opsVenueConfirmationTask.findMany({ where: { eventId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    return rows.map((row) => this.mapVenueTask(row));
  }

  async resolveVenueConfirmation(eventId: string, taskId: string, input: ResolveVenueConfirmationInput, actor: ResolvedEventOpsActor): Promise<PrismVenueConfirmationTask> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'venue confirmation', eventId);
    return this.prisma.$transaction(async (tx) => {
      const task = await tx.opsVenueConfirmationTask.findFirst({ where: { id: taskId, eventId } });
      if (!task) throw new NotFoundException('Venue confirmation not found');
      if (task.status !== 'open') throw new BadRequestException('This venue confirmation is already resolved');
      const updated = await tx.opsVenueConfirmationTask.update({ where: { id: taskId }, data: { status: input.outcome, note: input.note ?? '', resolvedAt: new Date(), resolvedBy: actor.name } });
      await writeAudit(this.auditWriter, eventId, actor.name, `Venue ${input.outcome === 'confirmed' ? 'confirmed' : 'unavailable'} for the new date`, {
        actorRole: actor.role, actorEmail: actor.email, actionType: AuditActionType.Update, category: AuditCategory.Events,
        affectedType: 'venue_confirmation_task', affectedId: taskId, metadata: { outcome: input.outcome, note: input.note ?? '' },
      }, { prisma: tx, correlationId: `venue-confirmation:${taskId}`, actorId: actor.id });
      return this.mapVenueTask(updated);
    });
  }

  private mapVenueTask(row: { id: string; eventId: string; decision: string; newEventDate: Date | null; status: string; note: string; createdAt: Date; resolvedAt: Date | null; resolvedBy: string | null }): PrismVenueConfirmationTask {
    return {
      id: row.id, eventId: row.eventId, decision: row.decision as PrismVenueConfirmationTask['decision'],
      newEventDate: row.newEventDate?.toISOString().slice(0, 10) ?? null, status: row.status as PrismVenueConfirmationTask['status'],
      note: row.note, createdAt: row.createdAt.toISOString(), resolvedAt: row.resolvedAt?.toISOString() ?? null, resolvedBy: row.resolvedBy,
    };
  }

  /** FR-96: what cancelling would cost, so PMCM sets the fee from the contract rather than typing it blind. The standard fee is 15% of the gross project amount (UAT 7.8); PMCM may go down to 10%. */
  async cancellationSummary(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismCancellationSummary> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'cancellation summary', eventId);
    return this.buildCancellationSummary(eventId, this.prisma);
  }

  private async buildCancellationSummary(eventId: string, db: PrismaService | Prisma.TransactionClient): Promise<PrismCancellationSummary> {
    const event = await db.opsEvent.findUnique({ where: { id: eventId }, select: { id: true, inquiry: { select: { conformeSignedAt: true } } } });
    if (!event) throw new NotFoundException('Event not found');
    const facts = await this.commercialFacts.getCancellationFacts(eventId, db);
    const conformeSigned = Boolean(event.inquiry?.conformeSignedAt);
    const bounds = cancellationFeeBounds(facts.contractAmount, conformeSigned);
    return { eventId, conformeSigned, ...facts, feeMinimum: bounds.minimum, feeMaximum: bounds.maximum, suggestedFee: bounds.maximum };
  }

  private async assertCancellationFee(eventId: string, input: EventDecisionInput, tx: Prisma.TransactionClient) {
    if (input.decision !== 'cancelled') return;
    const summary = await this.buildCancellationSummary(eventId, tx);
    if (input.cancellationFeeAmount < summary.feeMinimum || input.cancellationFeeAmount > summary.feeMaximum) {
      throw new BadRequestException(summary.conformeSigned
        ? `The cancellation fee must be between PHP ${summary.feeMinimum.toLocaleString('en-PH')} and PHP ${summary.feeMaximum.toLocaleString('en-PH')} (${CANCELLATION_FEE_POLICY.minPercent} to ${CANCELLATION_FEE_POLICY.maxPercent} percent of the contract)`
        : 'No cancellation fee applies before the conforme is signed');
    }
  }

  async list(eventId: string, actor: ResolvedEventOpsActor) {
    // Decision rows include commercial impact and actor details; event readers
    // such as clients and coordinators must not receive the full audit record.
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'event decision history', eventId);
    await this.requireEvent(eventId);
    return this.prisma.opsEventDecision.findMany({ where: { eventId }, orderBy: { decidedAt: 'asc' } });
  }

  async decide(eventId: string, input: EventDecisionInput, actor: ResolvedEventOpsActor) {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'event cancellation or postponement', eventId);
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (input.idempotencyKey) {
          const replay = await tx.opsEventDecision.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
          if (replay) return this.requireMatchingReplay(replay, eventId, input);
        }
        const event = await this.requireEvent(eventId, tx);
        const decisionId = `decision_${randomUUID()}`;
        // Consumption happens before any Operations or Commercial side effect, so a lost race stops the decision early.
        const freezeExceptionId = await this.consumeFreezeExceptionForDecision(tx, eventId, event.freezeStatus, input, decisionId);
        const { nextDate, nextStatus, ...priorState } = await this.validateEventState(tx, event, input);
        await this.assertCancellationFee(eventId, input, tx);
        const impacts = await this.loadImpacts(tx, eventId, input, event.eventDate, nextDate, actor);
        const fee = input.cancellationFeeAmount > 0 ? await this.cancellationFeeWriter.createConfirmedCancellationFeeSource(eventId, {
          amount: input.cancellationFeeAmount, reason: input.reason, idempotencyKey: `event-decision-fee:${decisionId}`,
        }, { id: actor.id ?? '', name: actor.name, role: actor.role, email: actor.email }, { prisma: tx, actorId: actor.id, correlationId: decisionId }) : null;
        const decision = await this.createDecision(tx, decisionId, eventId, input, actor, priorState, impacts.assignmentImpact, freezeExceptionId, fee?.id ?? null);
        await this.applyTransition(tx, eventId, input, nextStatus, nextDate);
        if (input.decision !== 'cancelled') await this.queueVenueConfirmation(tx, eventId, input, decision.id);
        await this.queueNotification(tx, event, eventId, input, decision.id);
        await this.notifySuppliers(tx, eventId, event.eventName, input, decision.id, impacts.supplierRows);
        await this.recordAudit(tx, eventId, input, actor, decision.id, priorState, impacts);
        return decision;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (!input.idempotencyKey || !this.isIdempotencyRace(error)) throw error;
      const replay = await this.prisma.opsEventDecision.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (!replay) throw error;
      return this.requireMatchingReplay(replay, eventId, input);
    }
  }

  /** FR-97: a moved date needs the venue re-confirmed; the downpayment carries over and no fee applies. */
  private async queueVenueConfirmation(tx: Prisma.TransactionClient, eventId: string, input: EventDecisionInput, decisionId: string) {
    await tx.opsVenueConfirmationTask.create({ data: {
      id: `vct_${randomUUID()}`, eventId, decisionId, decision: input.decision,
      newEventDate: input.newEventDate ? new Date(`${input.newEventDate}T00:00:00.000Z`) : null,
    } });
  }

  /**
   * Released suppliers hear that PMCM released them; suppliers kept on a rescheduled event hear the new date (or that
   * it is to be confirmed), once per address (UAT 7.7).
   */
  private async notifySuppliers(tx: Prisma.TransactionClient, eventId: string, eventName: string, input: EventDecisionInput, decisionId: string, supplierRows: Array<{ id: string; supplierEmail?: string | null }>) {
    if (input.decision === 'cancelled' || input.supplierImpact === 'release_obligations') {
      // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: each affected supplier receives a durable decision-scoped notice.
      for (const supplier of supplierRows) {
        const recipient = supplier.supplierEmail?.trim().toLowerCase();
        if (recipient) await writeNotification(this.notificationWriter, eventId, recipient, `PMCM released your supplier assignment for ${eventName} following ${input.decision}. Contact PMCM about contract and payment obligations.`, 'email', { idempotencyKey: `supplier-release:${decisionId}:${supplier.id}` }, { prisma: tx, correlationId: decisionId });
      }
      return;
    }
    const message = rescheduleSupplierNotice(eventName, input.newEventDate ?? null);
    const recipients = new Set(supplierRows.map((supplier) => supplier.supplierEmail?.trim().toLowerCase()).filter((email): email is string => Boolean(email)));
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: one durable notice per supplier address on the event.
    for (const recipient of recipients) {
      await writeNotification(this.notificationWriter, eventId, recipient, message, 'email', { idempotencyKey: `supplier-reschedule:${decisionId}:${recipient}` }, { prisma: tx, correlationId: decisionId });
    }
  }

  private requireMatchingReplay(replay: OpsEventDecision, eventId: string, input: EventDecisionInput) {
    if (replay.eventId !== eventId) throw new BadRequestException('Decision idempotency key belongs to another event');
    const storedImpact = this.asJsonRecord(replay.financialImpact);
    const samePayload = replay.decision === input.decision
      && replay.reason === input.reason
      && replay.supplierImpact === input.supplierImpact
      && storedImpact.cancellationFeeAmount === input.cancellationFeeAmount
      && storedImpact.depositTreatment === input.depositTreatment
      && (storedImpact.freezeExceptionId ?? null) === (input.freezeExceptionId ?? null)
      && (storedImpact.newEventDate ?? null) === (input.newEventDate ?? null);
    if (!samePayload) throw new BadRequestException('Decision idempotency key was reused for different content');
    return replay;
  }

  private asJsonRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  }

  private isIdempotencyRace(error: unknown): boolean {
    if (!error || typeof error !== 'object' || !('code' in error)) return false;
    if (error.code === 'P2002' || error.code === 'P2034') return true;
    // A serialization failure inside a raw query (for example an event row lock) surfaces as a Prisma raw-query
    // error that carries the PostgreSQL SQLSTATE 40001 in its metadata or message.
    const meta = 'meta' in error ? (error.meta as { code?: unknown } | undefined) : undefined;
    const message = 'message' in error ? String(error.message) : '';
    return meta?.code === '40001' || (error.code === 'P2010' && message.includes('40001'));
  }

  /**
   * A decision is recorded only before event day. Postponing moves the date and keeps the event's status, so
   * planning carries on to event day on the new date. "Date to be confirmed" pauses the event until a later
   * postponement sets a date and restores the status the pause replaced. Cancelling is terminal.
   */
  private async validateEventState(tx: Prisma.TransactionClient, event: Awaited<ReturnType<EventDecisionService['requireEvent']>>, input: EventDecisionInput) {
    const { status, eventDate } = event;
    if (event.archived || TERMINAL_STATUSES.has(status)) throw new BadRequestException(`Event is already ${event.archived ? 'archived' : status}`);
    if (!isBeforePrismEventDay(derivePrismLifecycleStage(event))) throw new BadRequestException('Decisions cannot be recorded once onsite has started');
    const nextDate = input.decision === 'postponed' && input.newEventDate ? new Date(input.newEventDate) : eventDate;
    if (Number.isNaN(nextDate.getTime())) throw new BadRequestException('New event date is invalid');
    return { status, eventDate: eventDate.toISOString(), nextDate, nextStatus: await this.nextStatus(tx, event, input) };
  }

  /** The status the decision leaves: cancelled, paused for a date, or the status a postponement carries on from. */
  private async nextStatus(tx: Prisma.TransactionClient, event: { id: string; status: string }, input: EventDecisionInput): Promise<string> {
    if (input.decision === 'cancelled') return 'cancelled';
    if (input.decision === 'date_to_be_confirmed') return DATE_TO_BE_CONFIRMED;
    return PAUSED_STATUSES.has(event.status) ? this.statusBeforePause(tx, event.id) : event.status;
  }

  /**
   * The status a paused event resumes: the newest decision's prior status that was not itself a pause. Events
   * left at "postponed" by the older rule resume the same way.
   */
  private async statusBeforePause(tx: Prisma.TransactionClient, eventId: string): Promise<string> {
    // QUERY_AUDIT_ALLOW_UNBOUNDED: one row per decision on a single event.
    const decisions = await tx.opsEventDecision.findMany({ where: { eventId }, orderBy: { decidedAt: 'desc' }, select: { priorState: true } });
    for (const decision of decisions) {
      const prior = this.asJsonRecord(decision.priorState).status;
      if (typeof prior === 'string' && !PAUSED_STATUSES.has(prior) && !TERMINAL_STATUSES.has(prior)) return prior;
    }
    return 'planning';
  }

  private async loadImpacts(
    tx: Prisma.TransactionClient,
    eventId: string,
    input: EventDecisionInput,
    currentDate: Date,
    nextDate: Date,
    actor: ResolvedEventOpsActor,
  ) {
    const transactionContext = {
      prisma: tx,
      correlationId: `event-decision:${eventId}:${input.idempotencyKey ?? input.decision}`,
      actorId: actor.id,
    };
    const assignmentImpact = await this.staffingCommands.applyEventDecisionAssignments(
      eventId,
      input,
      currentDate.toISOString(),
      nextDate.toISOString(),
      actor,
      transactionContext,
    );
    const supplierRows = await this.supplierDecisionOwner.findEventDecisionSupplierImpact(eventId, transactionContext);
    return {
      supplierRows,
      assignmentImpact,
    };
  }

  /**
   * Scope-changing decisions on a frozen event need an approved freeze exception for this event.
   * Each approval is single-use: the conditional update only succeeds while it is unconsumed, so a
   * concurrent second decision that loses the row lock sees count 0 and is rejected.
   */
  private async consumeFreezeExceptionForDecision(
    tx: Prisma.TransactionClient,
    eventId: string,
    freezeStatus: string,
    input: EventDecisionInput,
    decisionId: string,
  ): Promise<string | null> {
    if (freezeStatus !== 'frozen') return null;
    if (!input.freezeExceptionId) throw new BadRequestException('Frozen events require an approved freeze exception before a cancellation or postponement is recorded');
    const consumed = await tx.opsEventFreezeException.updateMany({
      where: { id: input.freezeExceptionId, eventId, status: 'approved', consumedAt: null },
      data: { consumedAt: new Date(), consumedByDecisionId: decisionId },
    });
    if (consumed.count !== 1) throw new BadRequestException('Freeze exception is not an unused approval for this event');
    return input.freezeExceptionId;
  }

  private createDecision(tx: Prisma.TransactionClient, decisionId: string, eventId: string, input: EventDecisionInput, actor: ResolvedEventOpsActor, priorState: { status: string; eventDate: string }, assignmentImpact: unknown, freezeExceptionId: string | null, billingSourceId: string | null) {
    return tx.opsEventDecision.create({ data: {
      id: decisionId, eventId, decision: input.decision, reason: input.reason,
      actorId: actor.id ?? actor.name, actorRole: actor.role, actorName: actor.name, actorEmail: actor.email ?? null,
      priorState: toPrismaJson(priorState), financialImpact: toPrismaJson({ cancellationFeeAmount: input.cancellationFeeAmount, depositTreatment: input.depositTreatment, newEventDate: input.newEventDate ?? null, freezeExceptionId, billingSourceId, status: billingSourceId ? 'approved_for_billing' : 'recorded_for_review' }),
      assignmentImpact: toPrismaJson(assignmentImpact), supplierImpact: input.supplierImpact, idempotencyKey: input.idempotencyKey ?? null,
    } });
  }

  private async applyTransition(tx: Prisma.TransactionClient, eventId: string, input: EventDecisionInput, nextStatus: string, nextDate: Date) {
    await tx.opsEvent.update({ where: { id: eventId }, data: { status: nextStatus, eventDate: nextDate } });
    await moveFileRequestDueDates(tx, eventId, nextDate);
    if (input.decision === 'cancelled' || input.supplierImpact === 'release_obligations') {
      await this.supplierDecisionOwner.releaseEventSupplierObligations(eventId, {
        prisma: tx,
        correlationId: `event-decision:${eventId}:${input.idempotencyKey ?? input.decision}`,
      });
    }
  }

  private async queueNotification(tx: Prisma.TransactionClient, event: Awaited<ReturnType<EventDecisionService['requireEvent']>>, eventId: string, input: EventDecisionInput, decisionId: string) {
    const recipient = event.inquiry?.email?.trim().toLowerCase();
    if (recipient && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) return writeNotification(this.notificationWriter, eventId, recipient, eventDecisionClientNotice(event.eventName, input.decision, input.newEventDate ?? null), 'email', { idempotencyKey: `event-decision:${decisionId}` }, { prisma: tx, correlationId: decisionId });
    await tx.opsEventDecision.update({ where: { id: decisionId }, data: { notificationIntent: 'not_queued', notificationReason: 'missing_verified_recipient' } });
  }

  private recordAudit(tx: Prisma.TransactionClient, eventId: string, input: EventDecisionInput, actor: ResolvedEventOpsActor, decisionId: string, priorState: { status: string; eventDate: string }, impacts: Awaited<ReturnType<EventDecisionService['loadImpacts']>>) {
    return writeAudit(this.auditWriter, eventId, actor.name, `Recorded event decision: ${input.decision}`, { actorRole: actor.role, actorEmail: actor.email, actionType: AuditActionType.Update, category: AuditCategory.Events, affectedType: 'event_decision', affectedId: decisionId, metadata: { priorState, reason: input.reason, financialImpact: { cancellationFeeAmount: input.cancellationFeeAmount, depositTreatment: input.depositTreatment }, assignmentImpact: impacts.assignmentImpact, supplierRows: impacts.supplierRows } }, { prisma: tx, correlationId: decisionId, actorId: actor.id });
  }

  private requireEvent(eventId: string, prisma: PrismaService | Prisma.TransactionClient = this.prisma) {
    return prisma.opsEvent.findUnique({ where: { id: eventId }, include: { inquiry: { select: { email: true } } } }).then((event) => {
      if (!event) throw new NotFoundException('Event not found');
      return event;
    });
  }
}
