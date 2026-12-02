import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { OpsPostEventAddendum } from '@prisma/client';
import { PrismaService, toPrismaJson } from '@prism/kernel/database';
import { renderAddendumPdf } from '@prism/kernel/shared';
import { AuditActionType, AuditCategory, OpsUserRole } from '@prism/kernel/event-core';
import { AUDIT_WRITER, EventAccessPolicyService, type AuditWriter, type ResolvedEventOpsActor, writeAudit } from '@prism/kernel/access-control';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, writeNotification } from '@prism/contexts/platform-ops';
import {
  CONFORME_VAT_RATE,
  addendumDocumentSchema,
  conformeNumber,
  conformeSignatureSchema,
  manilaToday,
  paymentMethodLine,
  vatOn,
  type PrepareAddendumInput,
  type PrismAddendumDocument,
  type PrismConformeSignature,
  type PrismPostEventAddendum,
  type SignAddendumInput,
} from '@prism/types';
import { isPrimaryClientContact } from '../../domain/proposal-client-review.policy';
import { readLivePaymentDetails } from './live-payment-details';
import { ConformeBillingService } from './conforme-billing.service';

const PMCM_CONSENT_VERSION = 'post-event-addendum-approval-v1';
const PMCM_CONSENT_TEXT = 'I approve this post-event addendum for PMCM Events Management and sign it as shown.';
const CLIENT_CONSENT_VERSION = 'post-event-addendum-client-signature-v1';
const CLIENT_CONSENT_TEXT = 'I confirm the post-event charges and waivers in this addendum and sign it for the company named.';
/** A post-event addendum is due a week after it is sent. */
const DUE_DAYS = 7;

/** A signature as stored on the addendum: the public fields, plus whose account signed and the request hashes. */
type StoredSignature = PrismConformeSignature & { actorId: string; ipHash: string | null; userAgentHash: string | null };
type RequestMetadata = { ip?: string; userAgent?: string };

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function storedSignatures(value: unknown): StoredSignature[] {
  return Array.isArray(value) ? (value as StoredSignature[]) : [];
}

export function mapPostEventAddendum(row: OpsPostEventAddendum): PrismPostEventAddendum {
  return {
    id: row.id,
    eventId: row.eventId,
    versionNumber: row.versionNumber,
    status: row.status as PrismPostEventAddendum['status'],
    document: addendumDocumentSchema.parse(row.document),
    documentSha256: row.documentSha256,
    statementId: row.statementId,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    // Explicit fields only: whose account signed and the request hashes stay in the evidence record.
    signatures: storedSignatures(row.signatures).map((signature) => conformeSignatureSchema.parse({
      id: signature.id, actorRole: signature.actorRole, actorName: signature.actorName, title: signature.title, phone: signature.phone,
      companyAddress: signature.companyAddress, mark: signature.mark, consentTextVersion: signature.consentTextVersion, signedAt: signature.signedAt,
    })),
  };
}

/**
 * UAT CON-4: the post-event addendum. PMCM groups the extra charges and waivers not yet on an addendum and signs it; the
 * client's signature completes it, bills the charges and issues the supplementary billing statement. A version the
 * client has not signed is replaced when PMCM sends the next one.
 */
/** The client signs only the live version they were shown, and only while its content is unaltered. */
function assertAddendumSignable(addendum: { status: string; versionNumber: number; documentSha256: string; documentContent: string }, input: SignAddendumInput) {
  if (addendum.status === 'withdrawn') throw new ConflictException('PMCM replaced this addendum with a newer version; refresh to sign it');
  if (addendum.versionNumber !== input.versionNumber || addendum.documentSha256 !== input.documentSha256.toLowerCase()) {
    throw new ConflictException('The displayed addendum version has changed; refresh before signing');
  }
  if (hash(addendum.documentContent) !== addendum.documentSha256) throw new ConflictException('Addendum content integrity check failed');
}

/** The client's signature with their consent, representative and mark; the IP and browser are kept only as hashes. */
function clientAddendumSignature(actor: ResolvedEventOpsActor, input: SignAddendumInput, metadata: RequestMetadata) {
  return {
    id: `pes_${randomUUID()}`, actorId: actor.id!, actorRole: 'client', actorName: input.representativeName,
    title: input.designation, phone: null, companyAddress: input.companyAddress, mark: input.mark,
    consentTextVersion: CLIENT_CONSENT_VERSION, consentText: CLIENT_CONSENT_TEXT, signedAt: new Date().toISOString(),
    ipHash: metadata.ip ? hash(metadata.ip) : null, userAgentHash: metadata.userAgent ? hash(metadata.userAgent) : null,
  };
}

@Injectable()
export class PostEventAddendumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EventAccessPolicyService,
    private readonly billing: ConformeBillingService,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notifications: NotificationOutboxWriter,
  ) {}

  async list(eventId: string, actor: ResolvedEventOpsActor): Promise<{ addenda: PrismPostEventAddendum[] }> {
    const event = await this.requireReadableEvent(eventId, actor, 'post-event addenda');
    const rows = await this.prisma.opsPostEventAddendum.findMany({
      where: { eventId: event.id, ...(actor.role === OpsUserRole.Client ? { status: { not: 'withdrawn' } } : {}) },
      orderBy: { versionNumber: 'desc' },
      take: 20,
    });
    return { addenda: rows.map(mapPostEventAddendum) };
  }

  /** The post-event addendum as a PDF in the conforme's layout, for PMCM and the event's client. */
  async pdf(eventId: string, addendumId: string, actor: ResolvedEventOpsActor) {
    await this.requireReadableEvent(eventId, actor, 'post-event addendum PDF');
    const row = await this.prisma.opsPostEventAddendum.findFirst({ where: { id: addendumId, eventId } });
    if (!row || (actor.role === OpsUserRole.Client && row.status === 'withdrawn')) throw new NotFoundException('Post-event addendum not found');
    const addendum = mapPostEventAddendum(row);
    return { fileName: `${addendum.document.number}.pdf`, pdf: renderAddendumPdf(addendum) };
  }

  async prepare(eventId: string, input: PrepareAddendumInput, actor: ResolvedEventOpsActor): Promise<PrismPostEventAddendum> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin], 'post-event addendum', eventId);
    this.requireVerified(actor);
    return this.prisma.$transaction(async (tx) => {
      // QUERY_AUDIT_RAW_SQL: one post-event addendum is prepared at a time per event.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('prism.post_event_addendum'), hashtext(${eventId}))`;
      const event = await tx.opsEvent.findUnique({ where: { id: eventId }, include: { inquiry: true } });
      if (!event) throw new NotFoundException('Event not found');
      if (!event.actualEndedAt) throw new BadRequestException('A post-event addendum needs a recorded event end');
      const waiting = await tx.opsPostEventAddendum.findFirst({ where: { eventId, status: 'awaiting_client' } });
      if (waiting) {
        await tx.opsPostEventAddendum.update({ where: { id: waiting.id }, data: { status: 'withdrawn' } });
        await tx.opsAdditionalBilling.updateMany({ where: { addendumId: waiting.id }, data: { addendumId: null } });
      }
      // QUERY_AUDIT_ALLOW_UNBOUNDED: the open post-event charges of one event.
      const items = await tx.opsAdditionalBilling.findMany({
        where: { eventId, addendumId: null, status: { in: ['pending', 'waived'] } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (!items.length) throw new ConflictException('Add an extra charge or a waiver before sending a post-event addendum');
      const latest = await tx.opsPostEventAddendum.findFirst({ where: { eventId }, orderBy: { versionNumber: 'desc' }, select: { versionNumber: true } });
      const version = (latest?.versionNumber ?? 0) + 1;
      const issuedOn = manilaToday();
      const vatRate = event.contractVatAmount ? CONFORME_VAT_RATE : 0;
      const subtotal = items.filter((item) => item.status === 'pending').reduce((sum, item) => sum + item.amount, 0);
      const vatAmount = vatOn(subtotal, vatRate);
      const total = subtotal + vatAmount;
      const payTo = (await readLivePaymentDetails(tx)).methods.map((method) => paymentMethodLine(method));
      const document: PrismAddendumDocument = {
        kind: 'addendum',
        purpose: 'post_event',
        number: `${conformeNumber(event.inquiryId, issuedOn)}-P${version}`,
        version,
        issuedOn,
        title: 'Post-event charges',
        summary: 'Extra charges and waivers after the event.',
        client: { companyName: event.inquiry.companyName ?? '', contactName: event.inquiry.clientName, email: event.inquiry.email },
        event: { name: event.eventName, date: event.eventDate.toISOString().slice(0, 10), venue: '' },
        lines: items.map((item) => ({
          label: item.description,
          detail: item.status === 'waived' ? `Waived: ${item.waiverReason ?? ''}`.trim() : '',
          amount: item.amount,
          waived: item.status === 'waived',
        })),
        previousTotal: event.contractTotal,
        subtotal,
        vatRate,
        vatAmount,
        total,
        newTotal: event.contractTotal === null ? null : event.contractTotal + total,
        paymentTerms: total > 0 ? [{ label: `Due within ${DUE_DAYS} days`, dueOn: addDays(issuedOn, DUE_DAYS), amount: total }] : [],
        payTo,
      };
      const documentContent = canonicalJson(document);
      const approver: StoredSignature = {
        id: `pes_${randomUUID()}`, actorId: actor.id!, actorRole: 'pmcm', actorName: actor.name,
        title: input.approver.title, phone: input.approver.phone || null, companyAddress: null, mark: input.approver.mark,
        consentTextVersion: PMCM_CONSENT_VERSION, signedAt: new Date().toISOString(), ipHash: null, userAgentHash: null,
      };
      const addendum = await tx.opsPostEventAddendum.create({
        data: {
          id: `pea_${randomUUID()}`, eventId, versionNumber: version, status: 'awaiting_client',
          document: toPrismaJson(document), documentContent, documentSha256: hash(documentContent),
          signatures: toPrismaJson([{ ...approver, consentText: PMCM_CONSENT_TEXT }]),
        },
      });
      await tx.opsAdditionalBilling.updateMany({ where: { id: { in: items.map((item) => item.id) } }, data: { addendumId: addendum.id } });
      await writeAudit(this.audit, eventId, actor.name, `Signed post-event addendum ${version} and sent it to the client`, {
        actorRole: actor.role, actorEmail: actor.email, actionType: AuditActionType.Create, category: AuditCategory.Finance,
        affectedType: 'post_event_addendum', affectedId: addendum.id,
        metadata: { versionNumber: version, total, items: items.length, replaced: waiting?.id ?? null },
      }, { prisma: tx, correlationId: `post-event-addendum:${addendum.id}`, actorId: actor.id });
      await writeNotification(this.notifications, eventId, event.inquiry.email, 'A post-event addendum is ready to sign. Sign in to the client portal and open the Conforme page of your event.', 'email', {}, { prisma: tx, correlationId: `post-event-addendum-ready:${addendum.id}` });
      return mapPostEventAddendum(addendum);
    }, { isolationLevel: 'Serializable' });
  }

  /** The client signs the version shown; that bills its charges and issues the supplementary billing statement. */
  async sign(eventId: string, addendumId: string, input: SignAddendumInput, actor: ResolvedEventOpsActor, metadata: RequestMetadata): Promise<PrismPostEventAddendum> {
    await this.access.requireActorRole(actor, [OpsUserRole.Client], 'post-event addendum signature', eventId);
    this.requireVerified(actor);
    const signed = await this.prisma.$transaction(async (tx) => {
      // QUERY_AUDIT_RAW_SQL: the signature serializes with PMCM replacing the version.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('prism.post_event_addendum'), hashtext(${eventId}))`;
      const addendum = await tx.opsPostEventAddendum.findFirst({ where: { id: addendumId, eventId } });
      if (!addendum) throw new NotFoundException('Post-event addendum not found');
      const event = await tx.opsEvent.findUnique({ where: { id: eventId }, include: { inquiry: true } });
      if (!event) throw new NotFoundException('Event not found');
      await this.access.requireCanReadEvent(actor, { ...event, inquiry: { email: event.inquiry.email } }, 'post-event addendum signature');
      if (!isPrimaryClientContact(actor.email, event.inquiry.email)) throw new ForbiddenException('Only the primary client contact can sign a post-event addendum');
      const signatures = storedSignatures(addendum.signatures);
      const prior = signatures.find((signature) => signature.actorRole === 'client');
      if (prior) {
        if (prior.actorId !== actor.id) throw new ForbiddenException('This addendum was signed from a different account');
        return addendum;
      }
      assertAddendumSignable(addendum, input);
      const clientSignature = clientAddendumSignature(actor, input, metadata);
      const completed = await tx.opsPostEventAddendum.update({
        where: { id: addendum.id },
        data: { status: 'completed', completedAt: new Date(), signatures: toPrismaJson([...signatures, clientSignature]) },
      });
      await tx.opsAdditionalBilling.updateMany({ where: { addendumId: addendum.id, status: 'pending' }, data: { status: 'billed' } });
      await writeAudit(this.audit, eventId, actor.name, `Client signed post-event addendum ${addendum.versionNumber}`, {
        actorRole: actor.role, actorEmail: actor.email, actionType: AuditActionType.Update, category: AuditCategory.Finance,
        affectedType: 'post_event_addendum', affectedId: addendum.id,
        metadata: { versionNumber: addendum.versionNumber, documentSha256: addendum.documentSha256, representative: input.representativeName },
      }, { prisma: tx, correlationId: `post-event-addendum-sign:${addendum.id}`, actorId: actor.id });
      return completed;
    }, { isolationLevel: 'Serializable' });
    // After commit: the statement generates its PDF outside the signing transaction. The billing sweep retries a failure.
    await this.billing.issueForPostEventAddendum(signed.id);
    return mapPostEventAddendum(await this.prisma.opsPostEventAddendum.findUniqueOrThrow({ where: { id: signed.id } }));
  }

  private async requireReadableEvent(eventId: string, actor: ResolvedEventOpsActor, resource: string) {
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId }, include: { inquiry: { select: { email: true } } } });
    if (!event) throw new NotFoundException('Event not found');
    if (actor.role === OpsUserRole.PmcmAdmin || actor.role === OpsUserRole.System) return event;
    await this.access.requireActorRole(actor, [OpsUserRole.Client], resource, eventId);
    await this.access.requireCanReadEvent(actor, event, resource);
    return event;
  }

  private requireVerified(actor: ResolvedEventOpsActor) {
    if (!actor.verified || !actor.id?.trim() || !actor.name?.trim()) throw new ForbiddenException('A verified account is required to sign a post-event addendum');
  }
}

