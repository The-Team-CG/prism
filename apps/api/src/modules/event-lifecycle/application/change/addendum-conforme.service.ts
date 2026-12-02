import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService, toPrismaJson } from '@prism/kernel/database';
import { renderAddendumPdf } from '@prism/kernel/shared';
import { AuditActionType, AuditCategory, OpsUserRole } from '@prism/kernel/event-core';
import { AUDIT_WRITER, EventAccessPolicyService, type AuditWriter, type ResolvedEventOpsActor, writeAudit } from '@prism/kernel/access-control';
import { COMMERCIAL_ADDENDUM_IMPACT_WRITER, isPrimaryClientContact, type CommercialAddendumImpactWriter } from '@prism/contexts/commercial';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, writeNotification } from '@prism/contexts/platform-ops';
import { addendumConformeDocumentSchema, addendumPlannedImpactsSchema, conformeDocumentSchema, conformeNumber, manilaToday, type PrepareAddendumInput, type PrismAddendumConformeExecution, type SignAddendumInput } from '@prism/types';
import { sha256, type AddendumConformeSnapshot } from './addendum-conforme-document';
import { buildChangeAddendumDocument, canonicalJson, eventVatRate } from '../../domain/conforme-document.policy';

const PMCM_CONSENT_VERSION = 'addendum-approval-v2';
const PMCM_CONSENT_TEXT = 'I approve this addendum for PMCM Events Management and sign it as shown.';
const CLIENT_CONSENT_VERSION = 'addendum-client-signature-v2';
const CLIENT_CONSENT_TEXT = 'I confirm the changes, amounts and payment terms in this addendum and sign it for the company named.';
import { mapAddendumConformeExecution } from './addendum-conforme.mappers';
import { planningWriteRefusal } from '../../domain/planning-write.policy';

type RequestMetadata = { ip?: string; userAgent?: string };
type ExecutionWithContext = Prisma.OpsAddendumConformeExecutionGetPayload<{ include: { signatures: true; event: { include: { inquiry: true } }; addendum: true } }>;
type ComparisonChanges = AddendumConformeSnapshot['comparison']['contract'];

@Injectable()
export class AddendumConformeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EventAccessPolicyService,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notifications: NotificationOutboxWriter,
    @Inject(COMMERCIAL_ADDENDUM_IMPACT_WRITER) private readonly commercial: CommercialAddendumImpactWriter,
  ) {}

  /**
   * PMCM sends an issued addendum to the client in the conforme's format and signs it as approver. One execution exists
   * per addendum version; a repeat returns it unchanged.
   */
  async requestExecution(eventId: string, addendumId: string, input: PrepareAddendumInput, actor: ResolvedEventOpsActor): Promise<PrismAddendumConformeExecution> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'addendum conforme request', eventId);
    this.requireVerifiedIdentity(actor);
    return this.prisma.$transaction(async (tx) => {
      // QUERY_AUDIT_RAW_SQL: serialize concurrent signing requests for one immutable addendum version.
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.addenda WHERE id = ${addendumId} FOR UPDATE`;
      const addendum = await tx.opsAddendum.findFirst({
        where: { id: addendumId, eventId },
        include: { conformeExecution: { include: { signatures: true } }, event: { include: { inquiry: true } } },
      });
      if (!addendum) throw new NotFoundException('Addendum not found');
      if (addendum.status === 'withdrawn') throw new ConflictException('A withdrawn addendum cannot be sent for conforme signature');
      if (addendum.conformeExecution) return mapAddendumConformeExecution(addendum.conformeExecution);
      const refusal = planningWriteRefusal(addendum.event, 'receive addendum conformes');
      if (refusal) throw new BadRequestException(refusal);

      const { event } = addendum;
      const signed = await tx.opsConformeExecution.findFirst({ where: { inquiryId: event.inquiryId, status: 'completed' }, orderBy: { completedAt: 'desc' }, select: { document: true } });
      const conforme = signed ? conformeDocumentSchema.parse(signed.document) : null;
      const issuedOn = manilaToday();
      const baseNumber = conforme?.kind === 'quotation' ? conforme.number : conformeNumber(event.inquiryId, issuedOn);
      const comparison = (addendum.comparison ?? {}) as { contract?: ComparisonChanges };
      const document = buildChangeAddendumDocument({
        number: `${baseNumber}-A${addendum.versionNumber}`,
        version: addendum.versionNumber,
        issuedOn,
        title: addendum.title,
        summary: addendum.summary,
        conforme,
        client: { companyName: event.inquiry.companyName ?? '', contactName: event.inquiry.clientName, email: event.inquiry.email },
        event: { name: event.eventName, date: event.eventDate.toISOString().slice(0, 10), venue: '' },
        changes: comparison.contract ?? [],
        financialDelta: addendum.financialDelta,
        previousTotal: event.contractTotal,
        vatRate: eventVatRate(event),
      });
      const documentContent = canonicalJson(document);
      const execution = await tx.opsAddendumConformeExecution.create({
        data: {
          id: `acx_${randomUUID()}`, addendumId, eventId, versionNumber: addendum.versionNumber,
          snapshot: toPrismaJson(this.snapshotOf(addendum, event.eventName)), document: toPrismaJson(document),
          documentContent, documentSha256: sha256(documentContent), status: 'awaiting_client',
        },
      });
      await tx.opsAddendumConformeSignature.create({
        data: {
          id: `acs_${randomUUID()}`, executionId: execution.id, actorId: actor.id!, actorRole: 'pmcm', actorName: actor.name,
          actorEmail: actor.email ?? null, consentTextVersion: PMCM_CONSENT_VERSION, consentText: PMCM_CONSENT_TEXT,
          mark: toPrismaJson(input.approver.mark), title: input.approver.title, phone: input.approver.phone || null,
        },
      });
      await writeAudit(this.audit, eventId, actor.name, `Signed addendum ${addendum.versionNumber} and sent it to the client`, {
        actorRole: actor.role, actorEmail: actor.email, actionType: AuditActionType.Create, category: AuditCategory.Documents,
        affectedType: 'addendum_conforme_execution', affectedId: execution.id,
        metadata: { addendumId, versionNumber: execution.versionNumber, documentSha256: execution.documentSha256, total: document.total },
      }, { prisma: tx, correlationId: `addendum-conforme-create:${execution.id}`, actorId: actor.id });
      await writeNotification(this.notifications, eventId, event.inquiry.email, 'An addendum to your conforme is ready to sign. Sign in to the client portal and open the Conforme page of your event.', 'email', {}, { prisma: tx, correlationId: `addendum-conforme-ready:${execution.id}` });
      return mapAddendumConformeExecution(await tx.opsAddendumConformeExecution.findUniqueOrThrow({ where: { id: execution.id }, include: { signatures: true } }));
    }, { isolationLevel: 'Serializable' });
  }

  /** The addendum as a PDF in the conforme's layout, for PMCM and the event's client. */
  async pdf(eventId: string, addendumId: string, actor: ResolvedEventOpsActor) {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System, OpsUserRole.Client], 'addendum PDF', eventId);
    const execution = await this.prisma.opsAddendumConformeExecution.findUnique({
      where: { addendumId }, include: { signatures: true, event: { include: { inquiry: true } } },
    });
    if (!execution || execution.eventId !== eventId) throw new NotFoundException('Addendum conforme not found');
    if (actor.role === OpsUserRole.Client) await this.access.requireCanReadEvent(actor, { ...execution.event, inquiry: { email: execution.event.inquiry.email } }, 'addendum PDF');
    const mapped = mapAddendumConformeExecution(execution);
    const number = mapped.document.kind === 'addendum' ? mapped.document.number : `addendum-${mapped.versionNumber}`;
    return { fileName: `${number}.pdf`, pdf: renderAddendumPdf(mapped) };
  }

  /** Only the event's verified primary client signs; their signature completes the addendum and applies its changes. */
  async signAsClient(eventId: string, addendumId: string, input: SignAddendumInput, actor: ResolvedEventOpsActor, metadata: RequestMetadata) {
    await this.access.requireActorRole(actor, [OpsUserRole.Client], 'addendum conforme signature', eventId);
    return this.sign(eventId, addendumId, input, actor, metadata);
  }

  private async sign(eventId: string, addendumId: string, input: SignAddendumInput, actor: ResolvedEventOpsActor, metadata: RequestMetadata) {
    this.requireVerifiedIdentity(actor);
    return this.prisma.$transaction(async (tx) => {
      // QUERY_AUDIT_RAW_SQL: lock order is addendum, then execution. Withdrawal takes the same order.
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.addenda WHERE id = ${addendumId} FOR UPDATE`;
      const execution = await tx.opsAddendumConformeExecution.findUnique({
        where: { addendumId }, include: { signatures: true, event: { include: { inquiry: true } }, addendum: true },
      });
      if (!execution || execution.eventId !== eventId) throw new NotFoundException('Addendum conforme not found');
      // QUERY_AUDIT_RAW_SQL: serialize the client signature on the immutable execution version.
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.addendum_conforme_executions WHERE id = ${execution.id} FOR UPDATE`;
      if (execution.addendum.status === 'withdrawn') throw new ConflictException('This addendum was withdrawn and can no longer be signed');
      await this.assertSignerScope(execution, actor);
      const prior = execution.signatures.find((signature) => signature.actorRole === 'client');
      if (prior) {
        if (prior.actorId !== actor.id) throw new ForbiddenException('This addendum was signed from a different account');
        return mapAddendumConformeExecution(execution);
      }
      this.assertDisplayedVersion(execution, input);
      const refusal = planningWriteRefusal(execution.event, 'sign addendum conformes');
      if (refusal) throw new BadRequestException(refusal);

      await tx.opsAddendumConformeSignature.create({
        data: {
          id: `acs_${randomUUID()}`, executionId: execution.id, actorId: actor.id!, actorRole: 'client', actorName: input.representativeName,
          actorEmail: actor.email ?? null, consentTextVersion: CLIENT_CONSENT_VERSION, consentText: CLIENT_CONSENT_TEXT,
          mark: toPrismaJson(input.mark), title: input.designation, companyAddress: input.companyAddress,
          ipHash: metadata.ip ? sha256(metadata.ip) : null, userAgentHash: metadata.userAgent ? sha256(metadata.userAgent) : null,
        },
      });
      return this.complete(tx, execution, actor);
    }, { isolationLevel: 'Serializable' });
  }

  /**
   * The client's signature completes the addendum: its stored plan is applied (pending -> effective), the billing line
   * records the signed version, and the event's signed totals move to the addendum's new total.
   */
  private async complete(tx: Prisma.TransactionClient, execution: ExecutionWithContext, actor: ResolvedEventOpsActor) {
    const completedAt = new Date();
    if (execution.addendum.status === 'pending') await this.makeEffective(tx, execution, completedAt);
    // The billing line carrying this addendum's delta is found through the addendum's own impact record, then matched by addendum id.
    const billingSourceId = await this.addendumBillingSourceId(tx, execution.addendumId);
    const trace = billingSourceId
      ? await this.commercial.recordConformeExecution({
        eventId: execution.eventId, addendumId: execution.addendumId, billingSourceId, versionNumber: execution.versionNumber,
        executionId: execution.id, documentSha256: execution.documentSha256, executedAt: completedAt.toISOString(),
      }, { prisma: tx, correlationId: execution.addendumId })
      : null;
    const document = structuredAddendum(execution.document);
    if (document && execution.event.contractTotal !== null) {
      await tx.opsEvent.update({
        where: { id: execution.eventId },
        data: {
          contractSubtotal: (execution.event.contractSubtotal ?? 0) + document.subtotal,
          contractVatAmount: (execution.event.contractVatAmount ?? 0) + document.vatAmount,
          contractTotal: execution.event.contractTotal + document.total,
        },
      });
    }
    const completed = await tx.opsAddendumConformeExecution.update({
      where: { id: execution.id }, data: { status: 'completed', completedAt, billingSourceId: trace?.billingSourceId ?? null }, include: { signatures: true },
    });
    await writeAudit(this.audit, execution.eventId, actor.name, 'Client signed the addendum; its changes are in effect', {
      actorRole: actor.role, actorEmail: actor.email, actionType: AuditActionType.Update, category: AuditCategory.Documents,
      affectedType: 'addendum_conforme_execution', affectedId: execution.id,
      metadata: { addendumId: execution.addendumId, versionNumber: execution.versionNumber, documentSha256: execution.documentSha256, billingSourceId: trace?.billingSourceId ?? null },
    }, { prisma: tx, correlationId: `addendum-conforme-sign:${execution.id}:client`, actorId: actor.id });
    return mapAddendumConformeExecution(completed);
  }

  /** The pending -> effective transition. The only place the stored plan is applied; it runs inside the client signature transaction. */
  private async makeEffective(tx: Prisma.TransactionClient, execution: ExecutionWithContext, effectiveAt: Date) {
    const transition = await tx.opsAddendum.updateMany({
      where: { id: execution.addendumId, status: 'pending' },
      data: { status: 'effective', effectiveAt },
    });
    if (transition.count !== 1) throw new ConflictException('This addendum is no longer pending');
    if (execution.addendum.plannedImpacts === null) throw new InternalServerErrorException('A pending addendum has no stored commercial plan');
    const plan = addendumPlannedImpactsSchema.parse(execution.addendum.plannedImpacts);
    const impacts = await this.commercial.apply({
      eventId: execution.eventId, addendumId: execution.addendumId, versionNumber: execution.versionNumber, plan,
    }, { prisma: tx, correlationId: execution.addendumId });
    if (impacts.length > 0) {
      await tx.opsAddendumImpact.createMany({
        data: impacts.map((impact) => ({
          id: `impact_${randomUUID()}`,
          eventId: execution.eventId,
          addendumId: execution.addendumId,
          targetType: impact.targetType,
          targetId: impact.targetId,
          beforeValue: toPrismaJson(impact.beforeValue),
          afterValue: toPrismaJson(impact.afterValue),
          deltaAmount: impact.deltaAmount,
        })),
      });
    }
  }

  private async addendumBillingSourceId(tx: Prisma.TransactionClient, addendumId: string): Promise<string | null> {
    const impact = await tx.opsAddendumImpact.findFirst({ where: { addendumId, targetType: 'billing_source' }, select: { targetId: true } });
    return impact?.targetId ?? null;
  }

  private requireVerifiedIdentity(actor: ResolvedEventOpsActor) {
    if (!actor.verified || !actor.id?.trim() || !actor.name?.trim()) throw new ForbiddenException('A verified account is required to sign an addendum conforme');
  }

  private async assertSignerScope(execution: ExecutionWithContext, actor: ResolvedEventOpsActor) {
    await this.access.requireCanReadEvent(actor, { ...execution.event, inquiry: { email: execution.event.inquiry.email } }, 'addendum conforme acknowledgment');
    if (!isPrimaryClientContact(actor.email, execution.event.inquiry.email)) throw new ForbiddenException('Only the primary client contact can sign an addendum');
  }

  private assertDisplayedVersion(execution: ExecutionWithContext, input: SignAddendumInput) {
    if (execution.versionNumber !== input.versionNumber || execution.documentSha256 !== input.documentSha256.toLowerCase()) {
      throw new ConflictException('The displayed addendum version has changed; refresh before signing');
    }
    if (execution.documentSha256 !== sha256(execution.documentContent)) throw new ConflictException('Addendum conforme content integrity check failed');
  }

  /** Client-safe snapshot: only the contract-level comparison is signed; supplier quote lines stay PMCM-only. */
  private snapshotOf(addendum: { versionNumber: number; title: string; summary: string; financialDelta: number; comparison: unknown }, eventName: string): AddendumConformeSnapshot {
    const comparison = (addendum.comparison ?? {}) as { contract?: ComparisonChanges };
    return {
      eventName, versionNumber: addendum.versionNumber, title: addendum.title, summary: addendum.summary,
      financialDelta: addendum.financialDelta, comparison: { contract: comparison.contract ?? [] },
    };
  }
}

/** The structured addendum, or null for one prepared as text before the format. */
function structuredAddendum(value: unknown) {
  const document = addendumConformeDocumentSchema.parse(value);
  return document.kind === 'addendum' ? document : null;
}
