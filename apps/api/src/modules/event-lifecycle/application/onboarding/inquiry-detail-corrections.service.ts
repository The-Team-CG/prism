import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OpsInquiry, OpsInquiryDetailChange, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import { AuditActionType, AuditCategory, OpsUserRole } from '@prism/kernel/event-core';
import {
  INQUIRY_FIELD_LABELS,
  type CorrectInquiryDetailInput,
  type InquiryCorrectableField,
  type PrismInquiryDetailChange,
  type PrismVerifiedEventActor,
} from '@prism/types';

const CORRECTABLE_STATUSES = new Set(['new', 'pending']);

export function inquiryFieldText(inquiry: OpsInquiry, field: InquiryCorrectableField): string {
  const value = inquiry[field];
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value == null ? '' : String(value);
}

export function inquiryFieldUpdate(field: InquiryCorrectableField, value: string): Prisma.OpsInquiryUpdateInput {
  if (field === 'eventDate') return { eventDate: new Date(value) };
  if (field === 'expectedGuests') return { expectedGuests: value ? Number(value) : null };
  if (field === 'eventName') return { eventName: value };
  if (field === 'eventType') return { eventType: value || 'Event' };
  return { [field]: value || null };
}

function mapDetailChange(row: OpsInquiryDetailChange): PrismInquiryDetailChange {
  return {
    id: row.id,
    inquiryId: row.inquiryId,
    field: row.field as InquiryCorrectableField,
    fromValue: row.fromValue,
    toValue: row.toValue,
    reason: row.reason,
    changedBy: row.changedBy,
    changedAt: row.changedAt.toISOString(),
  };
}

@Injectable()
export class InquiryDetailCorrectionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
  ) {}

  async correct(inquiryId: string, input: CorrectInquiryDetailInput, actor: PrismVerifiedEventActor): Promise<PrismInquiryDetailChange> {
    this.requirePmcm(actor);
    return this.prisma.$transaction(async (tx) => {
      const inquiry = await tx.opsInquiry.findUnique({ where: { id: inquiryId } });
      if (!inquiry) throw new NotFoundException('Inquiry not found');
      if (!CORRECTABLE_STATUSES.has(inquiry.status)) {
        throw new ConflictException('This inquiry has been decided. Change an accepted event from its own details.');
      }
      const fromValue = inquiryFieldText(inquiry, input.field);
      const toValue = input.field === 'expectedGuests' && input.value ? String(Number(input.value)) : input.value;
      if (fromValue === toValue) throw new BadRequestException(`${INQUIRY_FIELD_LABELS[input.field]} is unchanged`);
      await tx.opsInquiry.update({ where: { id: inquiryId }, data: inquiryFieldUpdate(input.field, toValue) });
      const change = await tx.opsInquiryDetailChange.create({ data: {
        id: `idc_${randomUUID()}`, inquiryId, field: input.field, fromValue, toValue, reason: input.reason, changedBy: actor.actorName,
      } });
      await writeAudit(this.auditWriter, undefined, actor.actorName, `Corrected ${INQUIRY_FIELD_LABELS[input.field].toLowerCase()} from "${fromValue}" to "${toValue}"`, {
        actorRole: actor.actorRole,
        actorEmail: actor.actorEmail,
        actionType: AuditActionType.Update,
        category: AuditCategory.Events,
        affectedType: 'inquiry',
        affectedId: inquiryId,
        affectedLabel: inquiry.eventName,
        metadata: { field: input.field, fromValue, toValue, reason: input.reason, actorId: actor.actorId },
      }, { prisma: tx, correlationId: `inquiry-detail:${change.id}`, actorId: actor.actorId });
      return mapDetailChange(change);
    });
  }

  async history(inquiryId: string, actor: PrismVerifiedEventActor): Promise<PrismInquiryDetailChange[]> {
    this.requirePmcm(actor);
    // QUERY_AUDIT_ALLOW_UNBOUNDED: one inquiry's correction history.
    const rows = await this.prisma.opsInquiryDetailChange.findMany({ where: { inquiryId }, orderBy: [{ changedAt: 'desc' }, { id: 'desc' }] });
    return rows.map(mapDetailChange);
  }

  private requirePmcm(actor: PrismVerifiedEventActor) {
    if (actor.actorRole !== OpsUserRole.PmcmAdmin && actor.actorRole !== OpsUserRole.System) {
      throw new ForbiddenException('Only PMCM can correct inquiry details');
    }
  }
}
