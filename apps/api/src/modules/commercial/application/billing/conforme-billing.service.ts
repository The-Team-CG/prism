import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import { AuditActionType, AuditCategory, OpsUserRole } from '@prism/kernel/event-core';
import { addendumDocumentSchema, type PrismVerifiedEventActor } from '@prism/types';
import { BillingOperationsService } from './billing-operations.service';

/** Signed conformes older than this are left to PMCM, so a failed issue is not retried for ever. */
const PENDING_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const SWEEP_LIMIT = 50;

/** The system issues these statements; PMCM still reviews and sends them from Billing. */
const SYSTEM_BILLING_ACTOR = { id: 'system', name: 'P.R.I.S.M', role: OpsUserRole.System, email: 'system@prism.local' } as const;

/** The billing source type of a post-event addendum's supplementary statement; it sits outside the conforme total. */
export const POST_EVENT_ADDENDUM_SOURCE = 'post_event_addendum';

/** The system's verified identity for one issuing run; like a signed-in session, it carries an expiry. */
function systemVerifiedActor(eventId: string) {
  const actor = SYSTEM_BILLING_ACTOR;
  return {
    id: actor.id, actorId: actor.id, role: actor.role, actorRole: actor.role, name: actor.name, actorName: actor.name,
    email: actor.email, actorEmail: actor.email, eventId, expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  } as unknown as PrismVerifiedEventActor;
}

/** The idempotency key of the billing source the sweep creates for a signed conforme. */
const conformeSourceKey = (eventId: string) => `conforme-billing-source:${eventId}`;

export type ConformeBillingOutcome =
  | { eventId: string; status: 'issued'; statementId: string }
  | { eventId: string; status: 'skipped'; reason: 'no_issued_proposal' | 'no_contract_amounts' }
  | { eventId: string; status: 'failed'; reason: string };

/**
 * UAT 5.3: once the signed conforme activates the client portal, the billing statement is created from the amounts the
 * client signed (the chosen package, and VAT when the conforme carried it) on PMCM's standard terms: 50% downpayment now
 * and the balance 7 days before the event. It is issued, not sent; PMCM sends it from Billing. A conforme signed before it
 * carried amounts, or missing payment details, is left to PMCM.
 */
@Injectable()
export class ConformeBillingService {
  private readonly logger = new Logger(ConformeBillingService.name);
  /** Events already tried in this process, so a failure is reported once rather than every minute. */
  private readonly attempted = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingOperationsService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
  ) {}

  async issuePending(now = new Date()): Promise<ConformeBillingOutcome[]> {
    const events = await this.prisma.opsEvent.findMany({
      where: { billingRequestedAt: { gte: new Date(now.getTime() - PENDING_WINDOW_MS) }, clientPortalStatus: 'unlocked', archived: false },
      select: { id: true },
      orderBy: { billingRequestedAt: 'asc' },
      take: SWEEP_LIMIT,
    });
    const candidates = events.map((event) => event.id).filter((id) => !this.attempted.has(id));
    if (candidates.length === 0) return [];
    // Billed: a statement exists, or PMCM made its own source. A source the sweep made without its statement is retried;
    // every step is keyed, so a retry finishes the run rather than repeating it.
    const [statements, sources] = await Promise.all([
      this.prisma.opsBillingStatement.findMany({ where: { eventId: { in: candidates } }, select: { eventId: true } }),
      this.prisma.opsBillingSource.findMany({ where: { eventId: { in: candidates } }, select: { eventId: true, idempotencyKey: true } }),
    ]);
    const billed = new Set([
      ...statements.map((row) => row.eventId),
      ...sources.filter((row) => row.idempotencyKey !== conformeSourceKey(row.eventId)).map((row) => row.eventId),
    ]);
    const outcomes: ConformeBillingOutcome[] = [];
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: at most SWEEP_LIMIT events, each issued in its own billing commands.
    for (const eventId of candidates.filter((id) => !billed.has(id))) {
      this.attempted.add(eventId);
      outcomes.push(await this.issueForEvent(eventId));
    }
    return outcomes;
  }

  /** Signed post-event addenda whose supplementary statement is not issued yet: issued now, retried within the window. */
  async issuePendingPostEvent(now = new Date()): Promise<ConformeBillingOutcome[]> {
    const pending = await this.prisma.opsPostEventAddendum.findMany({
      where: { status: 'completed', statementId: null, completedAt: { gte: new Date(now.getTime() - PENDING_WINDOW_MS) } },
      select: { id: true },
      orderBy: { completedAt: 'asc' },
      take: SWEEP_LIMIT,
    });
    const outcomes: ConformeBillingOutcome[] = [];
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: at most SWEEP_LIMIT addenda, each issued in its own billing commands.
    for (const { id } of pending.filter((row) => !this.attempted.has(row.id))) {
      this.attempted.add(id);
      const outcome = await this.issueForPostEventAddendum(id);
      if (outcome) outcomes.push(outcome);
    }
    return outcomes;
  }

  /**
   * UAT CON-4: the supplementary billing statement of a signed post-event addendum: its billed charges, VAT when the
   * conforme carried it, due on the addendum's date. Null when nothing is billed or the statement exists already.
   */
  async issueForPostEventAddendum(addendumId: string): Promise<ConformeBillingOutcome | null> {
    const addendum = await this.prisma.opsPostEventAddendum.findUnique({ where: { id: addendumId } });
    if (!addendum || addendum.status !== 'completed' || addendum.statementId) return null;
    const document = addendumDocumentSchema.parse(addendum.document);
    if (document.total <= 0) return null;
    const lineItems = [
      ...document.lines.filter((line) => !line.waived && line.amount !== null && line.amount > 0).map((line) => ({ label: line.label, amount: line.amount! })),
      ...(document.vatAmount > 0 ? [{ label: `${Math.round(document.vatRate * 100)}% VAT`, amount: document.vatAmount }] : []),
    ];
    const actor = SYSTEM_BILLING_ACTOR;
    const eventId = addendum.eventId;
    try {
      const source = await this.billing.createBillingSource(eventId, {
        sourceType: POST_EVENT_ADDENDUM_SOURCE,
        sourceLabel: `Post-event addendum ${document.number}`,
        lineItems,
        paymentSchedule: [{ label: 'Post-event charges', percentage: 100, dueDate: document.paymentTerms[0]?.dueOn ?? undefined }],
        paymentTermsPolicy: 'standard',
        idempotencyKey: `post-event-addendum-source:${addendum.id}`,
      }, actor);
      if (!(await this.isApproved(source.id))) await this.billing.approveBillingSource(eventId, source.id, { approvalNotes: `Issued automatically from post-event addendum ${document.number}, signed by the client` }, actor);
      const statement = await this.billing.generateBillingStatement(eventId, source.id, actor, systemVerifiedActor(eventId), `post-event-addendum-statement:${addendum.id}`);
      await this.prisma.opsPostEventAddendum.update({ where: { id: addendum.id }, data: { billingSourceId: source.id, statementId: statement.id } });
      // The client signed these exact charges, so the statement goes to them at once: its due date is already running.
      await this.billing.sendBillingStatement(eventId, statement.id, actor);
      return { eventId, status: 'issued', statementId: statement.id };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Supplementary statement for post-event addendum ${addendum.id} was not issued: ${reason}`);
      await this.auditSkip(eventId, `Supplementary billing statement was not issued for post-event addendum ${document.number}: ${reason}`);
      return { eventId, status: 'failed', reason };
    }
  }

  private async issueForEvent(eventId: string): Promise<ConformeBillingOutcome> {
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId }, select: { contractSubtotal: true, contractVatAmount: true, contractTotal: true } });
    if (event?.contractSubtotal == null || event.contractVatAmount == null) {
      return this.leaveToPmcm(eventId, 'no_contract_amounts', 'The conforme was signed before it carried its amounts; PMCM issues the billing statement');
    }
    const proposal = await this.prisma.opsProposalVersion.findFirst({
      where: { eventId, status: 'issued' },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true, title: true, approvedOption: true, alternativeCostEstimateId: true },
    });
    if (!proposal) return this.leaveToPmcm(eventId, 'no_issued_proposal', 'No issued proposal to bill from; PMCM issues the billing statement');
    const option = proposal.alternativeCostEstimateId && proposal.approvedOption ? ` (Option ${proposal.approvedOption})` : '';
    const lineItems = [
      { label: `${proposal.title}${option}`, amount: event.contractSubtotal },
      ...(event.contractVatAmount > 0 ? [{ label: '12% VAT', amount: event.contractVatAmount }] : []),
    ];
    const actor = SYSTEM_BILLING_ACTOR;
    const verified = systemVerifiedActor(eventId);
    try {
      const source = await this.billing.createBillingSource(eventId, {
        sourceType: 'approved_conforme',
        sourceLabel: `Signed conforme · proposal v${proposal.versionNumber}${option}`,
        lineItems,
        paymentSchedule: [{ label: 'Downpayment (50%)', percentage: 50 }, { label: 'Balance', percentage: 50 }],
        paymentTermsPolicy: 'standard',
        idempotencyKey: conformeSourceKey(eventId),
      }, actor);
      // A retry finds the source it made approved already (the keyed create replays its first answer, so read it).
      if (!(await this.isApproved(source.id))) await this.billing.approveBillingSource(eventId, source.id, { approvalNotes: 'Issued automatically from the signed conforme amounts' }, actor);
      const statement = await this.billing.generateBillingStatement(eventId, source.id, actor, verified, `conforme-billing-statement:${eventId}`);
      return { eventId, status: 'issued', statementId: statement.id };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Billing statement for ${eventId} was not issued automatically: ${reason}`);
      await this.auditSkip(eventId, `Billing statement was not issued automatically after the conforme: ${reason}`);
      return { eventId, status: 'failed', reason };
    }
  }

  private async isApproved(sourceId: string) {
    const source = await this.prisma.opsBillingSource.findUnique({ where: { id: sourceId }, select: { status: true } });
    return source?.status === 'approved';
  }

  private async leaveToPmcm(eventId: string, reason: 'no_issued_proposal' | 'no_contract_amounts', message: string): Promise<ConformeBillingOutcome> {
    await this.auditSkip(eventId, message);
    return { eventId, status: 'skipped', reason };
  }

  private auditSkip(eventId: string, action: string) {
    return writeAudit(this.auditWriter, eventId, SYSTEM_BILLING_ACTOR.name, action, {
      actorRole: OpsUserRole.System, actionType: AuditActionType.General, category: AuditCategory.Finance,
      affectedType: 'event', affectedId: eventId, severity: 'warning',
    });
  }
}
