import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OpsScopeChangeRequest, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import { AUDIT_WRITER, EventAccessPolicyService, type AuditWriter, type ResolvedEventOpsActor, writeAudit } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, eventSectionAction, writeNotification } from '@prism/contexts/platform-ops';
import type {
  PrismClientChangeRequest,
  PrismScopeChangeRequest,
  PrismScopeChangeStatus,
  ReviewScopeChangeRequestInput,
  ScopeChangeCategory,
  ScopeChangeImpactInput,
  SubmitScopeChangeRequestInput,
} from '@prism/types';
import type { ScopeChangeCommands } from '../../contracts/scope-change-commands.port';
import { consumeApprovedFreezeException } from './freeze-exception-consumption';
import { planningWriteRefusal } from '../../domain/planning-write.policy';

type ScopeEvent = Prisma.OpsEventGetPayload<{ include: { inquiry: { select: { email: true } } } }>;

const OPEN_STATUSES: PrismScopeChangeStatus[] = ['submitted', 'under_review'];

const CLIENT_SCOPE_CHANGE_STATUS: Record<PrismScopeChangeStatus, PrismClientChangeRequest['status']> = {
  submitted: 'under_review',
  under_review: 'under_review',
  approved: 'approved',
  rejected: 'not_approved',
  withdrawn: 'withdrawn',
};

function iso(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}

export function mapScopeChangeRequest(value: OpsScopeChangeRequest): PrismScopeChangeRequest {
  return {
    id: value.id,
    eventId: value.eventId,
    requestedByRole: value.requestedByRole as PrismScopeChangeRequest['requestedByRole'],
    requestedBy: value.requestedBy,
    title: value.title,
    description: value.description,
    category: value.category as ScopeChangeCategory,
    status: value.status as PrismScopeChangeStatus,
    decisionReason: value.decisionReason,
    clientResponse: value.clientResponse,
    impacts: { billing: value.billingImpact, supplier: value.supplierImpact, coordinator: value.coordinatorImpact, floorplan: value.floorplanImpact },
    impactReviewedAt: iso(value.impactReviewedAt),
    freezeExceptionId: value.freezeExceptionId,
    addendumId: value.addendumId,
    reviewedBy: value.reviewedBy,
    decidedBy: value.decidedBy,
    submittedAt: value.submittedAt.toISOString(),
    decidedAt: iso(value.decidedAt),
    withdrawnAt: iso(value.withdrawnAt),
  };
}

export function toClientScopeChangeRequest(value: OpsScopeChangeRequest): PrismClientChangeRequest {
  return {
    id: value.id,
    source: 'scope_change',
    requestedChange: value.title,
    category: value.category as ScopeChangeCategory,
    status: CLIENT_SCOPE_CHANGE_STATUS[value.status as PrismScopeChangeStatus] ?? 'under_review',
    clientResponse: value.clientResponse,
    updatedAt: value.updatedAt.toISOString(),
    withdrawable: value.status === 'submitted',
  };
}

@Injectable()
export class ScopeChangeRequestService implements ScopeChangeCommands {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EventAccessPolicyService,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notifications: NotificationOutboxWriter,
  ) {}

  private async requireEvent(eventId: string, prisma: PrismaService | Prisma.TransactionClient = this.prisma): Promise<ScopeEvent> {
    const event = await prisma.opsEvent.findUnique({ where: { id: eventId }, include: { inquiry: { select: { email: true } } } });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  private async requirePrimaryClient(actor: ResolvedEventOpsActor, event: ScopeEvent, resource: string) {
    await this.access.requireActorRole(actor, [OpsUserRole.Client], resource, event.id);
    if (!actor.verified) throw new ForbiddenException('Scope changes require a verified client session');
    await this.access.requireCanReadEvent(actor, event, resource);
  }

  private async requireOperator(actor: ResolvedEventOpsActor, eventId: string, resource: string) {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], resource, eventId);
  }

  async submit(eventId: string, input: SubmitScopeChangeRequestInput, actor: ResolvedEventOpsActor): Promise<PrismScopeChangeRequest> {
    const event = await this.requireEvent(eventId);
    if (actor.role === OpsUserRole.Client) {
      await this.requirePrimaryClient(actor, event, 'scope change request');
    } else {
      await this.requireOperator(actor, eventId, 'scope change request');
    }
    const refusal = planningWriteRefusal(event, 'accept scope change requests');
    if (refusal) throw new BadRequestException(refusal);
    const requestedByRole = actor.role === OpsUserRole.Client ? 'client' : 'pmcm';
    return this.prisma.$transaction(async (tx) => {
      const value = await tx.opsScopeChangeRequest.create({
        data: {
          id: `scope_change_${randomUUID()}`,
          eventId,
          requestedByRole,
          requestedBy: actor.name,
          requestedById: actor.id ?? null,
          title: input.title.trim(),
          description: input.description.trim(),
          category: input.category,
          status: 'submitted',
        },
      });
      await writeAudit(this.audit, eventId, actor.name, 'Submitted scope change request', { actorRole: actor.role, actionType: 'create', category: 'events', affectedType: 'scope_change_request', affectedId: value.id, metadata: { requestedByRole, category: value.category } }, { prisma: tx, correlationId: value.id, actorId: actor.id });
      if (requestedByRole === 'client') {
        await writeNotification(this.notifications, eventId, 'PMCM Admin', `Scope change requested for ${event.eventName}: ${value.title}`, undefined, { idempotencyKey: `scope-change-submitted:${value.id}`, action: eventSectionAction(eventId, 'changes') }, { prisma: tx, correlationId: value.id });
      }
      return mapScopeChangeRequest(value);
    }, { isolationLevel: 'Serializable' });
  }

  async withdraw(eventId: string, requestId: string, actor: ResolvedEventOpsActor): Promise<PrismScopeChangeRequest> {
    const event = await this.requireEvent(eventId);
    await this.requirePrimaryClient(actor, event, 'scope change withdrawal');
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.opsScopeChangeRequest.findFirst({ where: { id: requestId, eventId } });
      if (!existing) throw new NotFoundException('Scope change request not found');
      const withdrawn = await tx.opsScopeChangeRequest.updateMany({
        where: { id: requestId, eventId, status: 'submitted' },
        data: { status: 'withdrawn', withdrawnAt: new Date() },
      });
      if (withdrawn.count !== 1) throw new BadRequestException('Only a submitted scope change request can be withdrawn');
      const value = await tx.opsScopeChangeRequest.findUniqueOrThrow({ where: { id: requestId } });
      await writeAudit(this.audit, eventId, actor.name, 'Withdrew scope change request', { actorRole: actor.role, actionType: 'update', category: 'events', affectedType: 'scope_change_request', affectedId: requestId, metadata: { previousStatus: existing.status } }, { prisma: tx, correlationId: requestId, actorId: actor.id });
      return mapScopeChangeRequest(value);
    }, { isolationLevel: 'Serializable' });
  }

  async listForPmcm(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismScopeChangeRequest[]> {
    await this.requireOperator(actor, eventId, 'scope change register');
    await this.requireEvent(eventId);
    const values = await this.prisma.opsScopeChangeRequest.findMany({ where: { eventId }, orderBy: { submittedAt: 'desc' } });
    return values.map(mapScopeChangeRequest);
  }

  async listClientRequests(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismClientChangeRequest[]> {
    const event = await this.requireEvent(eventId);
    await this.access.requireCanReadEvent(actor, event, 'scope change requests');
    const values = await this.prisma.opsScopeChangeRequest.findMany({ where: { eventId }, orderBy: { submittedAt: 'desc' } });
    return values.map(toClientScopeChangeRequest);
  }

  async review(eventId: string, requestId: string, input: ReviewScopeChangeRequestInput, actor: ResolvedEventOpsActor): Promise<PrismScopeChangeRequest> {
    await this.requireOperator(actor, eventId, 'scope change review');
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.reviewInTransaction(eventId, requestId, input, actor);
      } catch (error) {
        if (attempt >= 2 || typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'P2034') throw error;
      }
    }
  }

  async startReviewWithLikelyImpact(eventId: string, requestId: string, impacts: ScopeChangeImpactInput, actor: ResolvedEventOpsActor): Promise<PrismScopeChangeRequest> {
    await this.requireOperator(actor, eventId, 'scope change review');
    return this.prisma.$transaction(async (tx) => {
      const event = await this.requireEvent(eventId, tx);
      const refusal = planningWriteRefusal(event, 'accept scope change decisions');
      if (refusal) throw new BadRequestException(refusal);
      const existing = await tx.opsScopeChangeRequest.findFirst({ where: { id: requestId, eventId } });
      if (!existing) throw new NotFoundException('Scope change request not found');
      await this.startReview(tx, eventId, actor, requestId, existing, new Date(), impacts);
      return mapScopeChangeRequest(await tx.opsScopeChangeRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }, { isolationLevel: 'Serializable' });
  }

  private reviewInTransaction(eventId: string, requestId: string, input: ReviewScopeChangeRequestInput, actor: ResolvedEventOpsActor) {
    return this.prisma.$transaction(async (tx) => {
      const event = await this.requireEvent(eventId, tx);
      const refusal = planningWriteRefusal(event, 'accept scope change decisions');
      if (refusal) throw new BadRequestException(refusal);
      const existing = await tx.opsScopeChangeRequest.findFirst({ where: { id: requestId, eventId } });
      if (!existing) throw new NotFoundException('Scope change request not found');
      if (!OPEN_STATUSES.includes(existing.status as PrismScopeChangeStatus)) throw new BadRequestException(`Scope change request is already ${existing.status}`);
      const now = new Date();
      if (input.decision === 'start_review') {
        await this.startReview(tx, eventId, actor, requestId, existing, now);
      } else if (input.decision === 'reject') {
        await this.reject(tx, eventId, actor, requestId, existing, input, now);
      } else {
        await this.approve(tx, event, actor, requestId, existing, input, now);
      }
      return mapScopeChangeRequest(await tx.opsScopeChangeRequest.findUniqueOrThrow({ where: { id: requestId } }));
    }, { isolationLevel: 'Serializable' });
  }

  private async startReview(tx: Prisma.TransactionClient, eventId: string, actor: ResolvedEventOpsActor, requestId: string, existing: OpsScopeChangeRequest, now: Date, likelyImpact?: ScopeChangeImpactInput) {
    if (existing.status !== 'submitted') throw new BadRequestException('Scope change request is already under review');
    const impactFlags = likelyImpact
      ? { billingImpact: likelyImpact.billing, supplierImpact: likelyImpact.supplier, coordinatorImpact: likelyImpact.coordinator, floorplanImpact: likelyImpact.floorplan }
      : {};
    await this.requireTransition(tx, { id: requestId, eventId, status: 'submitted' }, { status: 'under_review', reviewStartedAt: now, reviewedBy: actor.name, ...impactFlags });
    await this.recordReviewAudit(tx, eventId, actor, requestId, 'Started scope change review', 'update', { previousStatus: existing.status, likelyImpact: likelyImpact ?? null });
  }

  private async reject(tx: Prisma.TransactionClient, eventId: string, actor: ResolvedEventOpsActor, requestId: string, existing: OpsScopeChangeRequest, input: Extract<ReviewScopeChangeRequestInput, { decision: 'reject' }>, now: Date) {
    await this.requireTransition(tx, { id: requestId, eventId, status: { in: OPEN_STATUSES } }, {
      status: 'rejected', decisionReason: input.decisionReason.trim(), clientResponse: input.clientResponse?.trim() || null, decidedBy: actor.name, decidedAt: now, reviewedBy: actor.name,
    });
    await this.recordReviewAudit(tx, eventId, actor, requestId, 'Rejected scope change request', 'reject', { previousStatus: existing.status, decisionReason: input.decisionReason.trim() });
    await this.notifyClientDecision(tx, eventId, requestId, existing.title, 'not approved', input.clientResponse);
  }

  private async approve(tx: Prisma.TransactionClient, event: ScopeEvent, actor: ResolvedEventOpsActor, requestId: string, existing: OpsScopeChangeRequest, input: Extract<ReviewScopeChangeRequestInput, { decision: 'approve' }>, now: Date) {
    const eventId = event.id;
    const addendumId = input.addendumId ? await this.requireEventAddendum(tx, eventId, input.addendumId) : null;
    const freezeExceptionId = event.freezeStatus === 'frozen'
      ? await this.consumeFreezeExceptionForApproval(tx, eventId, input.freezeExceptionId)
      : null;
    await this.requireTransition(tx, { id: requestId, eventId, status: { in: OPEN_STATUSES } }, {
      status: 'approved',
      billingImpact: input.impacts.billing,
      supplierImpact: input.impacts.supplier,
      coordinatorImpact: input.impacts.coordinator,
      floorplanImpact: input.impacts.floorplan,
      impactReviewedAt: now,
      freezeExceptionId,
      addendumId,
      clientResponse: input.clientResponse?.trim() || null,
      decidedBy: actor.name,
      decidedAt: now,
      reviewedBy: actor.name,
    });
    await this.recordReviewAudit(tx, eventId, actor, requestId, 'Approved scope change request', 'approve', { previousStatus: existing.status, impacts: input.impacts, freezeExceptionId, addendumId });
    await this.notifyClientDecision(tx, eventId, requestId, existing.title, 'approved', input.clientResponse);
  }

  private notifyClientDecision(tx: Prisma.TransactionClient, eventId: string, requestId: string, title: string, outcome: 'approved' | 'not approved', clientResponse?: string) {
    const idempotencyKey = `scope-change-decision:${requestId}:${outcome === 'approved' ? 'approved' : 'rejected'}`;
    const response = clientResponse?.trim();
    const message = `Your scope change request “${title}” was ${outcome}.${response ? ` PMCM response: ${response}` : ''}`;
    return writeNotification(this.notifications, eventId, 'Client', message, undefined, { idempotencyKey, action: eventSectionAction(eventId, 'changes') }, { prisma: tx, correlationId: requestId });
  }

  private async requireTransition(tx: Prisma.TransactionClient, where: Prisma.OpsScopeChangeRequestWhereInput & { id: string; eventId: string }, data: Prisma.OpsScopeChangeRequestUncheckedUpdateManyInput) {
    const updated = await tx.opsScopeChangeRequest.updateMany({ where, data });
    if (updated.count !== 1) throw new BadRequestException('Scope change request changed before this decision was recorded; reload and try again');
  }

  private async consumeFreezeExceptionForApproval(tx: Prisma.TransactionClient, eventId: string, exceptionId: string | undefined) {
    if (!exceptionId) throw new BadRequestException('Frozen events require an approved freeze exception before a scope change is approved');
    await consumeApprovedFreezeException(tx, eventId, exceptionId);
    return exceptionId;
  }

  private async requireEventAddendum(tx: Prisma.TransactionClient, eventId: string, addendumId: string) {
    const addendum = await tx.opsAddendum.findFirst({ where: { id: addendumId, eventId }, select: { id: true } });
    if (!addendum) throw new BadRequestException('Addendum was not found for this event');
    return addendum.id;
  }

  private recordReviewAudit(tx: Prisma.TransactionClient, eventId: string, actor: ResolvedEventOpsActor, requestId: string, action: string, actionType: string, metadata: Record<string, unknown>) {
    return writeAudit(this.audit, eventId, actor.name, action, { actorRole: actor.role, actionType, category: 'events', affectedType: 'scope_change_request', affectedId: requestId, metadata }, { prisma: tx, correlationId: requestId, actorId: actor.id });
  }
}
