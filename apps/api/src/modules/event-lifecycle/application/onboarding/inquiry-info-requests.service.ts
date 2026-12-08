import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OpsInquiry, OpsInquiryInfoRequest, Prisma } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import { AuditActionType, AuditCategory, OpsUserRole } from '@prism/kernel/event-core';
import { PRISM_PORTAL_URLS, type PrismPortalUrls } from '@prism/kernel/shared';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, writeNotification } from '@prism/contexts/platform-ops';
import {
  INQUIRY_FIELD_LABELS,
  INQUIRY_INFO_REQUEST_EXPIRY_DAYS,
  INQUIRY_INFO_REQUEST_REMINDER_HOURS,
  INQUIRY_QUESTION_LABELS,
  prismCalendarDateKey,
  type AnswerInquiryQuestionsInput,
  type AskInquiryClientInput,
  type InquiryAskableField,
  type InquiryInfoRequestStatus,
  type PrismInquiryInfoRequest,
  type PrismPublicInquiryQuestions,
  type PrismVerifiedEventActor,
} from '@prism/types';
import { inquiryAnsweredNotice, inquiryQuestionsText } from '../../domain/client-message-templates';
import { inquiryFieldText, inquiryFieldUpdate } from './inquiry-detail-corrections.service';
import { PMCM_INQUIRY_NOTIFICATION_RECIPIENT } from './inquiries.service';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const OPEN_INQUIRY_STATUSES = new Set(['new', 'pending']);
const SWEEP_BATCH = 50;

type RequestWithInquiry = OpsInquiryInfoRequest & { inquiry: OpsInquiry };

const CLOSED_MESSAGES: Record<Exclude<InquiryInfoRequestStatus, 'open'>, string> = {
  answered: 'You already answered these questions. Reply to PMCM by email with anything else.',
  cancelled: 'PMCM no longer needs these answers. Reply to PMCM by email if something changed.',
  expired: 'This link has expired. Reply to PMCM by email, or ask them to send a new link.',
};

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function askedFields(row: Pick<OpsInquiryInfoRequest, 'fields'>): InquiryAskableField[] {
  return row.fields as InquiryAskableField[];
}

export function inquiryInfoRequestStatus(row: Pick<OpsInquiryInfoRequest, 'status' | 'expiresAt'>, inquiryStatus: string, now = new Date()): InquiryInfoRequestStatus {
  if (row.status !== 'open') return row.status as InquiryInfoRequestStatus;
  if (!OPEN_INQUIRY_STATUSES.has(inquiryStatus)) return 'cancelled';
  return row.expiresAt.getTime() <= now.getTime() ? 'expired' : 'open';
}

function mapRequest(row: OpsInquiryInfoRequest, inquiryStatus: string): PrismInquiryInfoRequest {
  return {
    id: row.id,
    inquiryId: row.inquiryId,
    fields: askedFields(row),
    note: row.note,
    status: inquiryInfoRequestStatus(row, inquiryStatus),
    askedBy: row.askedBy,
    askedAt: row.askedAt.toISOString(),
    remindedAt: row.remindedAt?.toISOString() ?? null,
    answeredAt: row.answeredAt?.toISOString() ?? null,
    answerMessage: row.answerMessage,
    expiresAt: row.expiresAt.toISOString(),
  };
}

function mapPublic(row: RequestWithInquiry): PrismPublicInquiryQuestions {
  const fields = askedFields(row);
  return {
    eventName: row.inquiry.eventName,
    clientName: row.inquiry.clientName,
    askedBy: row.askedBy,
    note: row.note,
    fields,
    current: Object.fromEntries(fields.map((field) => [field, inquiryFieldText(row.inquiry, field)])),
    status: inquiryInfoRequestStatus(row, row.inquiry.status),
    expiresAt: row.expiresAt.toISOString(),
  };
}

function changedAnswers(row: RequestWithInquiry, answers: AnswerInquiryQuestionsInput['answers'] = {}) {
  return askedFields(row).flatMap((field) => {
    const value = answers[field]?.trim() ?? '';
    const current = inquiryFieldText(row.inquiry, field);
    const next = field === 'expectedGuests' && value ? String(Number(value)) : value;
    return next && next !== current ? [{ field, fromValue: current, toValue: next }] : [];
  });
}

@Injectable()
export class InquiryInfoRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notifications: NotificationOutboxWriter,
    @Inject(PRISM_PORTAL_URLS) private readonly portals: PrismPortalUrls,
  ) {}

  async ask(inquiryId: string, input: Required<AskInquiryClientInput>, actor: PrismVerifiedEventActor): Promise<PrismInquiryInfoRequest> {
    this.requirePmcm(actor);
    const token = randomBytes(24).toString('base64url');
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const inquiry = await this.requireOpenInquiry(tx, inquiryId);
      await tx.opsInquiryInfoRequest.updateMany({ where: { inquiryId, status: 'open' }, data: { status: 'cancelled' } });
      const row = await tx.opsInquiryInfoRequest.create({ data: {
        id: `iqr_${randomUUID()}`, inquiryId, fields: input.fields, note: input.note, tokenHash: tokenHash(token),
        askedBy: actor.actorName, askedAt: now, expiresAt: new Date(now.getTime() + INQUIRY_INFO_REQUEST_EXPIRY_DAYS * DAY_MS),
      } });
      await writeNotification(this.notifications, undefined, inquiry.email, this.questionsText(inquiry, row, token, false), 'email', { idempotencyKey: `inquiry-questions:${row.id}` }, { prisma: tx, correlationId: `inquiry-questions:${row.id}:asked` });
      await this.auditPmcm(tx, actor, inquiry, 'asked', `Asked the client for ${row.fields.length ? askedFields(row).map((field) => INQUIRY_FIELD_LABELS[field].toLowerCase()).join(', ') : 'more detail'}`, { requestId: row.id, fields: row.fields, note: row.note });
      return mapRequest(row, inquiry.status);
    });
  }

  async list(inquiryId: string, actor: PrismVerifiedEventActor): Promise<PrismInquiryInfoRequest[]> {
    this.requirePmcm(actor);
    const inquiry = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId }, select: { status: true } });
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    const rows = await this.prisma.opsInquiryInfoRequest.findMany({ where: { inquiryId }, orderBy: [{ askedAt: 'desc' }, { id: 'desc' }], take: 20 });
    return rows.map((row) => mapRequest(row, inquiry.status));
  }

  async cancel(inquiryId: string, requestId: string, actor: PrismVerifiedEventActor): Promise<PrismInquiryInfoRequest> {
    this.requirePmcm(actor);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.opsInquiryInfoRequest.findFirst({ where: { id: requestId, inquiryId }, include: { inquiry: true } });
      if (!row) throw new NotFoundException('Question not found');
      if (inquiryInfoRequestStatus(row, row.inquiry.status) !== 'open') throw new ConflictException('These questions are no longer open');
      const updated = await tx.opsInquiryInfoRequest.update({ where: { id: requestId }, data: { status: 'cancelled' } });
      await this.auditPmcm(tx, actor, row.inquiry, 'withdrawn', 'Withdrew the questions sent to the client', { requestId });
      return mapRequest(updated, row.inquiry.status);
    });
  }

  async questions(token: string): Promise<PrismPublicInquiryQuestions> {
    return mapPublic(await this.requireByToken(token));
  }

  async answer(token: string, input: Required<AnswerInquiryQuestionsInput>): Promise<PrismPublicInquiryQuestions> {
    const row = await this.requireByToken(token);
    const status = inquiryInfoRequestStatus(row, row.inquiry.status);
    if (status !== 'open') throw new BadRequestException(CLOSED_MESSAGES[status]);
    const changes = changedAnswers(row, input.answers);
    if (changes.some(({ field, toValue }) => field === 'eventDate' && toValue < prismCalendarDateKey())) {
      throw new BadRequestException('Choose an event date from today onward');
    }
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.opsInquiryInfoRequest.updateMany({ where: { id: row.id, status: 'open' }, data: { status: 'answered', answeredAt: new Date(), answerMessage: input.message } });
      if (claimed.count === 0) throw new BadRequestException(CLOSED_MESSAGES.answered);
      if (changes.length) {
        await tx.opsInquiry.update({ where: { id: row.inquiryId }, data: Object.assign({}, ...changes.map((change) => inquiryFieldUpdate(change.field, change.toValue))) });
        await tx.opsInquiryDetailChange.createMany({ data: changes.map((change) => ({
          id: `idc_${randomUUID()}`, inquiryId: row.inquiryId, ...change, reason: "Answered PMCM's question", changedBy: 'Client',
        })) });
      }
      await writeAudit(this.auditWriter, undefined, row.inquiry.clientName, 'Client answered PMCM\'s questions', {
        actorRole: OpsUserRole.System, actionType: AuditActionType.Update, category: AuditCategory.Events,
        affectedType: 'inquiry', affectedId: row.inquiryId, affectedLabel: row.inquiry.eventName,
        metadata: { requestId: row.id, fields: changes.map(({ field }) => field), messageLength: input.message.length },
      }, { prisma: tx, correlationId: `inquiry-answer:${row.id}` });
      await writeNotification(this.notifications, undefined, PMCM_INQUIRY_NOTIFICATION_RECIPIENT, inquiryAnsweredNotice({
        clientName: row.inquiry.clientName, eventName: row.inquiry.eventName,
        fields: changes.map(({ field }) => INQUIRY_FIELD_LABELS[field].toLowerCase()), hasMessage: Boolean(input.message),
      }), 'email', { idempotencyKey: `inquiry-answer:${row.id}` }, { prisma: tx, correlationId: `inquiry-answer:${row.id}` });
    });
    return mapPublic(await this.requireByToken(token));
  }

  async sweep(now = new Date()): Promise<{ reminded: number; expired: number }> {
    const expired = await this.prisma.opsInquiryInfoRequest.updateMany({ where: { status: 'open', expiresAt: { lte: now } }, data: { status: 'expired' } });
    const due = await this.prisma.opsInquiryInfoRequest.findMany({
      where: { status: 'open', remindedAt: null, askedAt: { lte: new Date(now.getTime() - INQUIRY_INFO_REQUEST_REMINDER_HOURS * HOUR_MS) } },
      include: { inquiry: true },
      orderBy: { askedAt: 'asc' },
      take: SWEEP_BATCH,
    });
    let reminded = 0;
    for (const row of due) reminded += (await this.remind(row, now)) ? 1 : 0;
    return { reminded, expired: expired.count };
  }

  private async remind(row: RequestWithInquiry, now: Date): Promise<boolean> {
    if (!OPEN_INQUIRY_STATUSES.has(row.inquiry.status)) {
      await this.prisma.opsInquiryInfoRequest.updateMany({ where: { id: row.id, status: 'open' }, data: { status: 'cancelled' } });
      return false;
    }
    const token = randomBytes(24).toString('base64url');
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.opsInquiryInfoRequest.updateMany({ where: { id: row.id, status: 'open', remindedAt: null }, data: { remindedAt: now, reminderTokenHash: tokenHash(token) } });
      if (claimed.count === 0) return false;
      await writeNotification(this.notifications, undefined, row.inquiry.email, this.questionsText(row.inquiry, row, token, true), 'email', { idempotencyKey: `inquiry-questions-reminder:${row.id}` }, { prisma: tx, correlationId: `inquiry-questions:${row.id}:reminded` });
      return true;
    });
  }

  private questionsText(inquiry: Pick<OpsInquiry, 'eventName'>, row: OpsInquiryInfoRequest, token: string, reminder: boolean) {
    const days = Math.max(1, Math.ceil((row.expiresAt.getTime() - Date.now()) / DAY_MS));
    return inquiryQuestionsText({
      eventName: inquiry.eventName, askedBy: row.askedBy, note: row.note, reminder, days,
      questions: askedFields(row).map((field) => INQUIRY_QUESTION_LABELS[field].toLowerCase()),
      link: `${this.portals.client}/inquiry/questions?token=${token}`,
    });
  }

  private async requireByToken(token: string): Promise<RequestWithInquiry> {
    const hash = tokenHash(token);
    const row = await this.prisma.opsInquiryInfoRequest.findFirst({ where: { OR: [{ tokenHash: hash }, { reminderTokenHash: hash }] }, include: { inquiry: true } });
    if (!row) throw new NotFoundException('This link is not valid');
    return row;
  }

  private async requireOpenInquiry(tx: Prisma.TransactionClient, inquiryId: string) {
    const inquiry = await tx.opsInquiry.findUnique({ where: { id: inquiryId } });
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    if (!OPEN_INQUIRY_STATUSES.has(inquiry.status)) throw new ConflictException('This inquiry has been decided. Contact the client from the event instead.');
    return inquiry;
  }

  private auditPmcm(tx: Prisma.TransactionClient, actor: PrismVerifiedEventActor, inquiry: Pick<OpsInquiry, 'id' | 'eventName'>, step: 'asked' | 'withdrawn', action: string, metadata: Record<string, unknown>) {
    return writeAudit(this.auditWriter, undefined, actor.actorName, action, {
      actorRole: actor.actorRole, actorEmail: actor.actorEmail, actionType: AuditActionType.Update, category: AuditCategory.Events,
      affectedType: 'inquiry', affectedId: inquiry.id, affectedLabel: inquiry.eventName, metadata: { ...metadata, actorId: actor.actorId },
    }, { prisma: tx, correlationId: `inquiry-questions:${String(metadata.requestId)}:${step}`, actorId: actor.actorId });
  }

  private requirePmcm(actor: PrismVerifiedEventActor) {
    if (actor.actorRole !== OpsUserRole.PmcmAdmin && actor.actorRole !== OpsUserRole.System) {
      throw new ForbiddenException('Only PMCM can ask the client for details');
    }
  }
}
