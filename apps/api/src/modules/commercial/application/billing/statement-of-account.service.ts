import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { EventAccessPolicyService, scopeActorToEvent } from '@prism/kernel/access-control';
import { PrismaService } from '@prism/kernel/database';
import { OpsUserRole } from '@prism/kernel/event-core';
import { readEventAccessScope } from '@prism/contexts/read-models/event-scope';
import type { PrismStatementOfAccount, PrismVerifiedEventActor } from '@prism/types';
import { LIVE_RECEIPT_STATUSES, receiptBalance } from '../../domain/payment-receipt.policy';
import { buildStatementOfAccount, type StatementViewer } from '../../domain/statement-of-account.policy';
import { readLivePaymentDetails } from './live-payment-details';
import { paymentStatus } from './payment-ledger.store';
import { CLIENT_VISIBLE_MILESTONE } from './client-visible-milestone';

const MAX_ROWS = 2000;

const CLIENT_VISIBLE_STATEMENT = { sentAt: { not: null } } satisfies Prisma.OpsBillingStatementWhereInput;
const PMCM_VISIBLE_MILESTONE = { supersededAt: null } satisfies Prisma.OpsPaymentMilestoneWhereInput;

@Injectable()
export class StatementOfAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: EventAccessPolicyService,
  ) {}

  async statementFor(eventId: string, verifiedActor: PrismVerifiedEventActor): Promise<PrismStatementOfAccount> {
    const actor = this.policy.resolveEventScopedActor(verifiedActor);
    const scope = await readEventAccessScope(this.prisma, eventId);
    if (!scope) throw new NotFoundException('Event not found');
    const scoped = scopeActorToEvent(actor, scope);
    await this.policy.requireActorRole(scoped.actor, [OpsUserRole.Client, OpsUserRole.PmcmAdmin, OpsUserRole.System], 'statement of account', eventId);
    await this.policy.requireCanReadEvent(scoped.actor, scope, 'statement of account', scoped.scope);
    return this.buildStatement(eventId, scope.eventName, scoped.actor.role === OpsUserRole.Client ? 'client' : 'pmcm');
  }

  async paymentQr(eventId: string, imageId: string, verifiedActor: PrismVerifiedEventActor): Promise<{ bytes: Buffer; contentType: string }> {
    const statement = await this.statementFor(eventId, verifiedActor);
    const shown = statement.payTo.some((method) => 'qrImageId' in method && method.qrImageId === imageId);
    const image = shown ? await this.prisma.opsPmcmPaymentQrImage.findUnique({ where: { id: imageId }, select: { bytes: true, contentType: true } }) : null;
    if (!statement.available || !image) throw new NotFoundException('Payment QR image not found');
    return { bytes: Buffer.from(image.bytes), contentType: image.contentType };
  }

  async buildStatement(eventId: string, eventName: string, viewer: StatementViewer): Promise<PrismStatementOfAccount> {
    const clientView = viewer === 'client';
    const milestoneVisibility = clientView ? CLIENT_VISIBLE_MILESTONE : PMCM_VISIBLE_MILESTONE;
    const [statement, milestones, records, receipts, openDisputes, paymentDetails] = await Promise.all([
      this.prisma.opsBillingStatement.findFirst({
        where: { eventId, ...(clientView ? CLIENT_VISIBLE_STATEMENT : {}) },
        orderBy: [{ generatedAt: 'desc' }, { id: 'asc' }],
        select: { id: true, number: true, totalAmount: true, sentAt: true, generatedAt: true, paymentDetailsRevision: true },
      }),
      this.prisma.opsPaymentMilestone.findMany({
        where: { eventId, ...milestoneVisibility },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        select: { id: true, label: true, dueDate: true, amount: true, amountPaid: true, creditApplied: true, remainingBalance: true, status: true },
        // QUERY_AUDIT_ALLOW_BOUNDED_TAKE: an event has a handful of these; MAX_ROWS only keeps the read finite.
        take: MAX_ROWS,
      }),
      this.prisma.opsPaymentRecord.findMany({
        where: { eventId, milestone: milestoneVisibility },
        orderBy: [{ paymentDate: 'asc' }, { id: 'asc' }],
        select: { id: true, milestoneId: true, receiptId: true, amountReceived: true, paymentDate: true, paymentMethod: true, referenceNumber: true, reversesRecordId: true },
        // QUERY_AUDIT_ALLOW_BOUNDED_TAKE: an event has a handful of these; MAX_ROWS only keeps the read finite.
        take: MAX_ROWS,
      }),
      this.prisma.opsPaymentReceipt.findMany({
        where: { eventId, status: { in: [...LIVE_RECEIPT_STATUSES, 'rejected'] } },
        include: {
          records: { select: { amountReceived: true } },
          refunds: { select: { id: true, amount: true, refundedDate: true, method: true, referenceNumber: true } },
        },
        // QUERY_AUDIT_ALLOW_BOUNDED_TAKE: an event has a handful of these; MAX_ROWS only keeps the read finite.
        take: MAX_ROWS,
      }),
      this.prisma.opsBillingDispute.findMany({
        where: { eventId, status: 'open' },
        select: { statementId: true, milestoneId: true, amount: true },
        // QUERY_AUDIT_ALLOW_BOUNDED_TAKE: an event has a handful of these; MAX_ROWS only keeps the read finite.
        take: MAX_ROWS,
      }),
      readLivePaymentDetails(this.prisma),
    ]);
    const live = receipts.filter((receipt) => (LIVE_RECEIPT_STATUSES as readonly string[]).includes(receipt.status));
    const figures = buildStatementOfAccount({
      viewer,
      statement,
      milestones: milestones.map((milestone) => milestone.status === 'superseded' ? { ...milestone, status: paymentStatus(milestone.amountPaid, milestone.amount) } : milestone),
      records,
      refunds: live.flatMap((receipt) => receipt.refunds),
      receipts: receipts.map((receipt) => ({
        id: receipt.id,
        amount: receipt.amount,
        receivedDate: receipt.receivedDate,
        method: receipt.method,
        referenceNumber: receipt.referenceNumber,
        status: receipt.status,
        source: receipt.source,
        rejectionReason: receipt.rejectionReason,
        intendedMilestoneId: receipt.intendedMilestoneId,
        hasProof: Boolean(receipt.evidenceObjectId),
        unapplied: receiptBalance(receipt.amount, receipt.records, receipt.refunds).unapplied,
        createdAt: receipt.createdAt,
      })),
      openDisputes: openDisputes.filter((dispute) => !statement || dispute.statementId === statement.id),
      paymentDetails,
    });
    return { eventId, eventName, generatedAt: new Date().toISOString(), ...figures };
  }
}
