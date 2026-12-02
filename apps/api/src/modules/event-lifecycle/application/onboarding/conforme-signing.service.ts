import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import { AuditActionType, AuditCategory, OpsUserRole } from '@prism/kernel/event-core';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, writeNotification } from '@prism/contexts/platform-ops';
import { CONFORME_COMMERCIAL_SOURCE, type ConformeCommercialSource } from '@prism/contexts/commercial';
import {
  DEFAULT_CONFORME_NOTES,
  buildConformeQuotation,
  conformeNumber,
  manilaToday,
  conformeDocumentSchema,
  signatureMarkSchema,
  type PrepareConformeInput,
  type PrismConformeDraft,
  type PrismConformeExecution,
  type PrismConformeQuotationSource,
  type PrismVerifiedEventActor,
  type SignConformeExecutionInput,
} from '@prism/types';
import type { OpsConformeExecution, OpsConformeSignature, OpsInquiry, Prisma } from '@prisma/client';
import { canonicalJson, contractAmounts, sha256 } from '../../domain/conforme-document.policy';
import { InquiriesService } from './inquiries.service';
import { renderConformePdf } from '@prism/kernel/shared';

type Db = Prisma.TransactionClient;
type ExecutionRow = OpsConformeExecution & { signatures: OpsConformeSignature[] };

const PMCM_CONSENT_VERSION = 'conforme-approval-v2';
const PMCM_CONSENT_TEXT = 'I approve this conforme for PMCM Events Management and sign it as shown.';
const CLIENT_CONSENT_VERSION = 'conforme-client-signature-v2';
const CLIENT_CONSENT_TEXT = 'I confirm the event arrangements, amounts and payment terms in this conforme and sign it for the company named.';

/**
 * UAT 5.1–5.2: the conforme. PMCM prepares each version from the approved proposal package and signs it as approver;
 * the client signs the conforme page, which completes it, fixes the contract amounts on the event and opens the full
 * workspace. A version the client has not signed is replaced by the next one.
 */
type SignableExecution = {
  status: string;
  templateVersion: number;
  documentSha256: string;
  documentContent: string;
  document: unknown;
  inquiry: { status: string; conformeSignedAt: Date | null };
};

/**
 * The quotation the client is about to sign, once it is the live version they were shown, unaltered, and its
 * inquiry can still be signed.
 */
function signableDocument(execution: SignableExecution, input: SignConformeExecutionInput) {
  if (execution.status === 'superseded') throw new ConflictException('PMCM replaced this conforme with a newer version; refresh to sign it');
  if (execution.status !== 'awaiting_client') throw new ConflictException('This conforme has already been completed');
  if (execution.templateVersion !== input.templateVersion || execution.documentSha256 !== input.documentSha256.toLowerCase()) {
    throw new ConflictException('The displayed conforme version has changed; refresh before signing');
  }
  if (sha256(execution.documentContent) !== execution.documentSha256) throw new ConflictException('Conforme content integrity check failed');
  if (execution.inquiry.status !== 'accepted' || execution.inquiry.conformeSignedAt) throw new ConflictException('Inquiry is no longer eligible for conforme signing');
  const document = conformeDocumentSchema.parse(execution.document);
  if (document.kind !== 'quotation') throw new ConflictException('This conforme must be prepared again before it can be signed');
  return document;
}

/** The client's signature with their consent, representative and mark; the IP and browser are kept only as hashes. */
function recordClientSignature(tx: Db, executionId: string, actor: PrismVerifiedEventActor, input: SignConformeExecutionInput, requestMetadata: { ip?: string; userAgent?: string }, now: Date) {
  return tx.opsConformeSignature.create({
    data: {
      id: `cfs_${randomUUID()}`, executionId, actorId: actor.actorId, actorRole: 'client',
      actorName: input.representativeName, actorEmail: actor.actorEmail ?? null,
      consentTextVersion: CLIENT_CONSENT_VERSION, consentText: CLIENT_CONSENT_TEXT,
      mark: input.mark as unknown as Prisma.InputJsonValue, title: input.designation, companyAddress: input.companyAddress,
      ipHash: requestMetadata.ip ? sha256(requestMetadata.ip) : null,
      userAgentHash: requestMetadata.userAgent ? sha256(requestMetadata.userAgent) : null,
      signedAt: now,
    },
  });
}

@Injectable()
export class ConformeSigningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inquiriesService: InquiriesService,
    @Inject(CONFORME_COMMERCIAL_SOURCE) private readonly commercial: ConformeCommercialSource,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notificationOutboxWriter: NotificationOutboxWriter,
  ) {}

  /** What the next version would be built from, the notes it starts with and PMCM's last approver details. */
  async draft(inquiryId: string, actor: PrismVerifiedEventActor): Promise<PrismConformeDraft> {
    this.requirePmcm(actor);
    const inquiry = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId } });
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    const source = await this.quotationSource(this.prisma, inquiry);
    const previous = await this.prisma.opsConformeExecution.findFirst({ where: { inquiryId }, orderBy: { templateVersion: 'desc' }, select: { document: true } });
    const previousDocument = previous ? conformeDocumentSchema.parse(previous.document) : null;
    return {
      source,
      defaultNotes: previousDocument?.kind === 'quotation' ? previousDocument.notes : [...DEFAULT_CONFORME_NOTES],
      approver: await this.lastApproval(actor.actorId),
    };
  }

  /** The title, phone and signature this PMCM user last approved a conforme or addendum with. */
  async myApproval(actor: PrismVerifiedEventActor) {
    this.requirePmcm(actor);
    return { approval: await this.lastApproval(actor.actorId) };
  }

  private async lastApproval(actorId: string) {
    const select = { title: true, phone: true, mark: true, signedAt: true } as const;
    const where = { actorId, actorRole: 'pmcm', title: { not: null } };
    const [conforme, addendum] = await Promise.all([
      this.prisma.opsConformeSignature.findFirst({ where, orderBy: { signedAt: 'desc' }, select }),
      this.prisma.opsAddendumConformeSignature.findFirst({ where, orderBy: { signedAt: 'desc' }, select }),
    ]);
    const latest = [conforme, addendum].filter((row) => row !== null).sort((a, b) => b.signedAt.getTime() - a.signedAt.getTime())[0];
    return latest?.title ? { title: latest.title, phone: latest.phone, mark: latest.mark ? signatureMarkSchema.parse(latest.mark) : null } : null;
  }

  /** Builds the next version from the approved proposal, signs it for PMCM and asks the client to sign. */
  async prepare(inquiryId: string, input: PrepareConformeInput, actor: PrismVerifiedEventActor): Promise<PrismConformeExecution> {
    this.requirePmcm(actor);
    return this.prisma.$transaction(async (tx) => {
      // QUERY_AUDIT_RAW_SQL: lock the inquiry so a new version serializes with signing and the scanned-conforme upload.
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.inquiries WHERE id = ${inquiryId} FOR UPDATE`;
      const inquiry = await tx.opsInquiry.findUnique({ where: { id: inquiryId } });
      if (!inquiry) throw new NotFoundException('Inquiry not found');
      if (inquiry.status !== 'accepted') throw new ConflictException('Only accepted inquiries can receive a conforme');
      if (inquiry.conformeSignedAt) throw new ConflictException('This inquiry already has a signed conforme');
      const source = await this.quotationSource(tx, inquiry);
      const latest = await tx.opsConformeExecution.findFirst({ where: { inquiryId }, orderBy: { templateVersion: 'desc' } });
      if (latest?.status === 'awaiting_client') await this.supersede(tx, latest, source.version, actor);

      const document = buildConformeQuotation(source, input);
      const documentContent = canonicalJson(document);
      const templateContent = canonicalJson({ vatEnabled: input.vatEnabled, notes: document.notes });
      const executionId = `cfx_${randomUUID()}`;
      await tx.opsConformeExecution.create({
        data: {
          id: executionId, inquiryId, templateVersion: source.version,
          templateContent, templateSha256: sha256(templateContent),
          document: document as unknown as Prisma.InputJsonValue, documentContent, documentSha256: sha256(documentContent),
          status: 'awaiting_client',
        },
      });
      await tx.opsConformeSignature.create({
        data: {
          id: `cfs_${randomUUID()}`, executionId, actorId: actor.actorId, actorRole: 'pmcm', actorName: actor.actorName,
          actorEmail: actor.actorEmail ?? null, consentTextVersion: PMCM_CONSENT_VERSION, consentText: PMCM_CONSENT_TEXT,
          mark: input.approver.mark as unknown as Prisma.InputJsonValue, title: input.approver.title, phone: input.approver.phone || null,
        },
      });
      // The conforme reminder clock starts when the conforme is first sent, after the proposal (UAT 5.x).
      if (!inquiry.conformeSentAt) await tx.opsInquiry.update({ where: { id: inquiryId }, data: { conformeSentAt: new Date() } });
      await writeAudit(this.auditWriter, undefined, actor.actorName, `Prepared and signed conforme version ${source.version} for the client`, {
        actorRole: actor.actorRole, actorEmail: actor.actorEmail, actionType: AuditActionType.Create,
        category: AuditCategory.Documents, affectedType: 'conforme_execution', affectedId: executionId,
        metadata: { inquiryId, templateVersion: source.version, documentSha256: sha256(documentContent), total: document.total, vatEnabled: input.vatEnabled },
      }, { prisma: tx, correlationId: `conforme-create:${executionId}` });
      await writeNotification(this.notificationOutboxWriter, undefined, inquiry.email, 'Your conforme is ready to sign. Sign in to the client portal and open the Conforme page of your event.', 'email', {}, { prisma: tx, correlationId: `conforme-ready:${executionId}` });
      return this.toPublicExecution(await this.requireExecution(tx, executionId));
    }, { isolationLevel: 'Serializable' });
  }

  async latestForPmcm(inquiryId: string, actor: PrismVerifiedEventActor): Promise<PrismConformeExecution> {
    this.requirePmcm(actor);
    const execution = await this.prisma.opsConformeExecution.findFirst({ where: { inquiryId }, orderBy: { templateVersion: 'desc' }, include: { signatures: true } });
    if (!execution) throw new NotFoundException('Conforme execution not found');
    return this.toPublicExecution(execution);
  }

  /** The latest version as a PDF in PMCM's format, signed or ready to print and sign by hand. */
  async pdfForPmcm(inquiryId: string, actor: PrismVerifiedEventActor) {
    return this.pdf(await this.latestForPmcm(inquiryId, actor));
  }

  /**
   * One event's conforme for its client: the newest version PMCM sent, waiting for the signature or signed. Null until
   * PMCM sends one. The event must come from an inquiry under the verified client's email, as for signing.
   */
  async forClientEvent(eventId: string, actor: PrismVerifiedEventActor): Promise<{ execution: PrismConformeExecution | null }> {
    const execution = await this.clientEventExecution(eventId, actor);
    return { execution: execution ? this.toPublicExecution(execution) : null };
  }

  async pdfForClientEvent(eventId: string, actor: PrismVerifiedEventActor) {
    const execution = await this.clientEventExecution(eventId, actor);
    if (!execution) throw new NotFoundException('PMCM has not sent the conforme for this event yet');
    return this.pdf(this.toPublicExecution(execution));
  }

  async currentForClient(actor: PrismVerifiedEventActor): Promise<{ executions: PrismConformeExecution[] }> {
    const email = this.requireClient(actor);
    const waiting = await this.prisma.opsConformeExecution.findMany({
      where: { status: 'awaiting_client', inquiry: { normalizedEmail: email } },
      orderBy: { createdAt: 'desc' }, take: 20, include: { signatures: true },
    });
    const executions = waiting.length ? waiting : await this.prisma.opsConformeExecution.findMany({
      where: { status: 'completed', inquiry: { normalizedEmail: email } },
      orderBy: { completedAt: 'desc' }, take: 1, include: { signatures: true },
    });
    if (!executions.length) throw new NotFoundException('No conforme is ready for this account');
    // A version prepared before its event was linked names the event through its inquiry, so the portal can open it.
    const unlinked = executions.filter((execution) => !execution.eventId).map((execution) => execution.inquiryId);
    const events = unlinked.length ? await this.prisma.opsEvent.findMany({ where: { inquiryId: { in: unlinked } }, select: { id: true, inquiryId: true } }) : [];
    return {
      executions: executions.map((execution) => this.toPublicExecution({ ...execution, eventId: execution.eventId ?? events.find((event) => event.inquiryId === execution.inquiryId)?.id ?? null })),
    };
  }

  /** The client signs the version shown; that completes the conforme and opens the full event workspace. */
  async signForClient(input: SignConformeExecutionInput, actor: PrismVerifiedEventActor, requestMetadata: { ip?: string; userAgent?: string }): Promise<PrismConformeExecution> {
    const email = this.requireClient(actor);
    const snapshot = await this.prisma.opsConformeExecution.findUnique({ where: { id: input.executionId }, select: { inquiryId: true } });
    if (!snapshot) throw new NotFoundException('Conforme execution not found');
    return this.prisma.$transaction(async (tx) => {
      // QUERY_AUDIT_RAW_SQL: inquiry-first lock order serializes the signature with new versions and the scanned upload.
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.inquiries WHERE id = ${snapshot.inquiryId} FOR UPDATE`;
      const execution = await tx.opsConformeExecution.findUnique({ where: { id: input.executionId }, include: { inquiry: true, signatures: true } });
      if (!execution) throw new NotFoundException('Conforme execution not found');
      await this.assertSignerScope(tx, execution, email, actor);
      const prior = execution.signatures.find((signature) => signature.actorRole === 'client');
      if (prior) {
        if (prior.actorId !== actor.actorId) throw new ForbiddenException('This conforme was signed from a different account');
        return this.toPublicExecution(execution);
      }
      const document = signableDocument(execution, input);
      await this.inquiriesService.requireConformeReady(tx, execution.inquiryId);

      const now = new Date();
      await recordClientSignature(tx, execution.id, actor, input, requestMetadata, now);
      const { event } = await this.inquiriesService.activateAfterConforme(tx, execution.inquiryId, now);
      await tx.opsEvent.update({ where: { id: event.id }, data: contractAmounts(document) });
      await tx.opsConformeExecution.update({ where: { id: execution.id }, data: { eventId: event.id, status: 'completed', completedAt: now } });
      await writeNotification(this.notificationOutboxWriter, event.id, execution.inquiry.email, 'Your event workspace is ready', 'email', {}, { prisma: tx, correlationId: `conforme-activated:${execution.id}` });
      await writeAudit(this.auditWriter, event.id, actor.actorName, 'Client signed the conforme; the event workspace is open', {
        actorRole: OpsUserRole.Client, actorEmail: actor.actorEmail, actionType: AuditActionType.Update, category: AuditCategory.Documents,
        affectedType: 'conforme_execution', affectedId: execution.id,
        metadata: { inquiryId: execution.inquiryId, templateVersion: execution.templateVersion, documentSha256: execution.documentSha256, total: document.total, representative: input.representativeName, designation: input.designation },
      }, { prisma: tx, correlationId: `conforme-complete:${execution.id}` });
      return this.toPublicExecution(await this.requireExecution(tx, execution.id));
    }, { isolationLevel: 'Serializable' });
  }

  /** Only the client the conforme was sent to signs it, and within their event session when it is scoped. */
  private async assertSignerScope(tx: Db, execution: { inquiryId: string; eventId: string | null; inquiry: { normalizedEmail: string } }, email: string, actor: PrismVerifiedEventActor) {
    if (execution.inquiry.normalizedEmail !== email) throw new ForbiddenException('This conforme is not linked to the verified client account');
    if (!actor.eventId) return;
    const linkedEvent = execution.eventId ?? (await tx.opsEvent.findFirst({ where: { inquiryId: execution.inquiryId }, select: { id: true } }))?.id;
    if (linkedEvent !== actor.eventId) throw new ForbiddenException('This conforme is outside the scoped event session');
  }

  /** The approved package, client, event and payment details the next version is built from. */
  private async quotationSource(db: Db, inquiry: OpsInquiry): Promise<PrismConformeQuotationSource> {
    const { eventId, briefing } = await this.inquiriesService.requireConformeReady(db, inquiry.id);
    const approved = await this.commercial.approvedPackage(eventId, { prisma: db, correlationId: `conforme-source:${inquiry.id}` });
    if (!approved) throw new ConflictException('The client approved the proposal without choosing Option A or B; ask them to approve it again with their choice');
    const latest = await db.opsConformeExecution.findFirst({ where: { inquiryId: inquiry.id }, orderBy: { templateVersion: 'desc' }, select: { templateVersion: true } });
    const issuedOn = manilaToday();
    return {
      number: conformeNumber(inquiry.id, issuedOn),
      version: (latest?.templateVersion ?? 0) + 1,
      issuedOn,
      client: { companyName: inquiry.companyName ?? '', contactName: inquiry.clientName, email: inquiry.email },
      event: { name: inquiry.eventName, date: (briefing?.confirmedDate ?? inquiry.eventDate).toISOString().slice(0, 10), venue: briefing?.venue ?? '' },
      proposal: { versionNumber: approved.versionNumber, title: approved.title, option: approved.option },
      categories: approved.package.categories,
      payTo: await this.commercial.payTo({ prisma: db, correlationId: `conforme-source:${inquiry.id}` }),
    };
  }

  private async supersede(tx: Db, latest: OpsConformeExecution, replacementVersion: number, actor: PrismVerifiedEventActor) {
    await tx.opsConformeExecution.update({ where: { id: latest.id }, data: { status: 'superseded' } });
    await writeAudit(this.auditWriter, latest.eventId ?? undefined, actor.actorName, 'Replaced the unsigned conforme with a new version', {
      actorRole: actor.actorRole, actorEmail: actor.actorEmail, actionType: AuditActionType.Update,
      category: AuditCategory.Documents, affectedType: 'conforme_execution', affectedId: latest.id,
      metadata: { inquiryId: latest.inquiryId, templateVersion: latest.templateVersion, replacedByVersion: replacementVersion },
    }, { prisma: tx, correlationId: `conforme-supersede:${latest.id}` });
  }

  private async requireExecution(db: Db, id: string) {
    const execution = await db.opsConformeExecution.findUnique({ where: { id }, include: { signatures: true } });
    if (!execution) throw new NotFoundException('Conforme execution not found');
    return execution;
  }

  private pdf(execution: PrismConformeExecution) {
    const number = execution.document.kind === 'quotation' ? execution.document.number : 'conforme';
    return { fileName: `${number}-v${execution.templateVersion}.pdf`, pdf: renderConformePdf(execution) };
  }

  private toPublicExecution(execution: ExecutionRow): PrismConformeExecution {
    return {
      id: execution.id, inquiryId: execution.inquiryId, eventId: execution.eventId,
      templateVersion: execution.templateVersion, document: conformeDocumentSchema.parse(execution.document),
      documentSha256: execution.documentSha256,
      status: execution.status as PrismConformeExecution['status'],
      createdAt: execution.createdAt.toISOString(), completedAt: execution.completedAt?.toISOString() ?? null,
      signatures: execution.signatures.map((signature) => ({
        id: signature.id, actorRole: signature.actorRole, actorName: signature.actorName,
        title: signature.title, phone: signature.phone, companyAddress: signature.companyAddress,
        mark: signature.mark ? signatureMarkSchema.parse(signature.mark) : null,
        consentTextVersion: signature.consentTextVersion, signedAt: signature.signedAt.toISOString(),
      })),
    };
  }

  private requirePmcm(actor: PrismVerifiedEventActor) {
    if (actor.actorRole !== OpsUserRole.PmcmAdmin && actor.actorRole !== OpsUserRole.System) throw new ForbiddenException('PMCM access is required');
  }

  private async clientEventExecution(eventId: string, actor: PrismVerifiedEventActor) {
    const email = this.requireClient(actor);
    if (actor.eventId && actor.eventId !== eventId) throw new ForbiddenException('This conforme is outside the scoped event session');
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId }, select: { inquiryId: true, inquiry: { select: { normalizedEmail: true } } } });
    if (!event?.inquiryId || event.inquiry?.normalizedEmail !== email) throw new NotFoundException('Event not found');
    return this.prisma.opsConformeExecution.findFirst({
      where: { inquiryId: event.inquiryId, status: { in: ['awaiting_client', 'completed'] } },
      orderBy: { templateVersion: 'desc' }, include: { signatures: true },
    });
  }

  private requireClient(actor: PrismVerifiedEventActor) {
    const email = actor.actorEmail?.trim().toLowerCase();
    if (actor.actorRole !== OpsUserRole.Client || !actor.actorId?.trim() || !actor.actorName?.trim() || !email) throw new ForbiddenException('A verified client account is required');
    return email;
  }
}
