import { BadRequestException, Inject, Injectable, ServiceUnavailableException, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import type { Prisma } from '@prisma/client';
import { AUDIT_WRITER, EventAccessPolicyService, type AuditWriter, type ResolvedEventOpsActor, writeAudit } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import { DOCUMENT_VAULT, PROPOSAL_REVIEW_OWNER, type DocumentVault, type ProposalReviewOwner } from '@prism/contexts/event-lifecycle';
import { OPERATIONS_EVENT_REFERENCE_READER, type OperationsEventReferenceReader } from '@prism/contexts/event-lifecycle/operations-reference';
import { isClientPortalOpen, proposalPackage, proposalPackageLimit, type PrismProposalDraftSource, type PrismProposalPackage, type CreateCostEstimateInput, type IssueProposalVersionInput, type PrismCostEstimate, type PrismEstimateLineSource, type PrismEventProposalResponse, type PrismPreviousCostEstimate, type PrismProposalVersion, type PrismVerifiedEventActor } from '@prism/types';
import { StorageObjectService } from '@prism/contexts/platform-ops';
import { createHash, randomUUID } from 'node:crypto';
import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import { renderProposalPdf } from './proposal-pdf';
import { isPrimaryClientContact } from '../../domain/proposal-client-review.policy';

export const PROPOSAL_LIFECYCLE_POLICY = {
  issuedVersionsImmutable: true,
  versionNumbering: 'monotonic_per_event',
  revisionMode: 'supersede_prior_retain_history',
  revisionsAllowed: 'event_unlocked_before_event_day',
  clientNegativeDecisionReasonRequired: true,
} as const;

@Injectable()
export class ProposalLifecycleService {

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EventAccessPolicyService,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(DOCUMENT_VAULT) private readonly documentVault: DocumentVault,
    @Inject(PROPOSAL_REVIEW_OWNER) private readonly proposalReviewOwner: ProposalReviewOwner,
    @Inject(OPERATIONS_EVENT_REFERENCE_READER) private readonly eventReferences: OperationsEventReferenceReader,
    @Optional() @Inject(StorageObjectService) private readonly storageObjectService?: StorageObjectService,
  ) {}

  async createCostEstimate(eventId: string, input: CreateCostEstimateInput, actor: ResolvedEventOpsActor): Promise<PrismCostEstimate> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'cost estimate', eventId);
    return this.prisma.$transaction(async (tx) => {
      const event = await tx.opsEvent.findUnique({ where: { id: eventId } });
      if (!event) throw new NotFoundException('Event not found');
      await this.access.requireCanReadEvent(actor, event, 'cost estimate');
      if (event.archived) throw new BadRequestException('Cost estimates require an unlocked event');
      // FR-43: an open bid prices its cost estimate in the locked pre-conforme record before the client signs.
      if (event.clientPortalStatus === 'locked' && !(await this.eventReferences.isOpenBidWorkspace(eventId, { prisma: tx, correlationId: `cost-estimate:${eventId}` }))) {
        throw new BadRequestException('Cost estimates require an unlocked event or an open bid workspace');
      }
      const totalAmount = input.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitAmount), 0);
      const estimate = await tx.opsCostEstimate.create({ data: {
        id: `ce_${randomUUID()}`, eventId, budgetAmount: input.budgetAmount, totalAmount, notes: input.notes,
        lines: { create: input.lines.map((line, position) => ({ id: `cel_${randomUUID()}`, position, category: line.category, description: line.description, quantity: line.quantity, unitAmount: line.unitAmount, totalAmount: Math.round(line.quantity * line.unitAmount), sourceLineId: line.sourceLineId ?? null })) },
      }, include: { lines: true } });
      await writeAudit(this.audit, eventId, actor.email ?? actor.name, 'Created cost estimate', { actorRole: actor.role, actionType: 'create', category: 'billing', affectedType: 'cost_estimate', affectedId: estimate.id, metadata: { budgetAmount: input.budgetAmount, totalAmount, alignment: totalAmount <= input.budgetAmount ? 'within_budget' : 'over_budget', reusedEstimateId: input.reuseEstimateId ?? null } }, { prisma: tx, correlationId: estimate.id, actorId: actor.id });
      return this.mapEstimate(estimate);
    }, { isolationLevel: 'Serializable' });
  }

  /**
   * FR-19: the event's selected supplier quotes as estimate lines, one per supplier. The line is named for the category,
   * not the supplier, because the client reads estimate lines in the proposal; PMCM adjusts the price and wording.
   */
  async selectedQuoteLines(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismEstimateLineSource[]> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'cost estimate sources', eventId);
    // QUERY_AUDIT_ALLOW_UNBOUNDED: one event's selected quotes, at most one per requested category and supplier.
    const quotes = await this.prisma.opsSupplierQuote.findMany({ where: { eventId, status: 'selected' }, orderBy: [{ category: 'asc' }, { supplierName: 'asc' }], select: { category: true, supplierName: true, amount: true } });
    return quotes.map((quote) => ({ category: quote.category, description: `${quote.category} package`, quantity: 1, unitAmount: quote.amount }));
  }

  /** FR-19: up to three latest estimates from the same client's other events, by contact email. */
  async previousCostEstimates(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismPreviousCostEstimate[]> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'previous cost estimates', eventId);
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId }, select: { inquiry: { select: { email: true } } } });
    if (!event) throw new NotFoundException('Event not found');
    const email = event.inquiry?.email?.trim().toLowerCase();
    if (!email) return [];
    // QUERY_AUDIT_ALLOW_UNBOUNDED: one client's other events, capped below.
    const others = await this.prisma.opsEvent.findMany({
      where: { id: { not: eventId }, inquiry: { email: { equals: email, mode: 'insensitive' } } },
      orderBy: [{ eventDate: 'desc' }, { id: 'desc' }],
      take: 10,
      select: { id: true, eventName: true, eventDate: true },
    });
    const results: PrismPreviousCostEstimate[] = [];
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: at most ten events, stopping after three estimates.
    for (const other of others) {
      if (results.length >= 3) break;
      const estimate = await this.prisma.opsCostEstimate.findFirst({ where: { eventId: other.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { lines: true } });
      if (!estimate) continue;
      results.push({
        eventId: other.id,
        eventName: other.eventName,
        eventDate: other.eventDate.toISOString().slice(0, 10),
        totalAmount: estimate.totalAmount,
        lines: estimate.lines.map((line) => ({ category: line.category, description: line.description, quantity: Number(line.quantity), unitAmount: line.unitAmount })),
      });
    }
    return results;
  }

  /** UAT 4.7: what each package of a version includes, grouped by category; Option A, then Option B when offered. */
  private async proposalPackages(costEstimateId: string, alternativeCostEstimateId: string | null, db: Pick<Prisma.TransactionClient, 'opsCostEstimateLine'> = this.prisma): Promise<PrismProposalPackage[]> {
    const ids = [costEstimateId, ...(alternativeCostEstimateId ? [alternativeCostEstimateId] : [])];
    // QUERY_AUDIT_ALLOW_UNBOUNDED: the lines of at most two estimates of one proposal version.
    const lines = await db.opsCostEstimateLine.findMany({ where: { estimateId: { in: ids } }, orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { estimateId: true, category: true, description: true, quantity: true, totalAmount: true } });
    return ids.map((id) => proposalPackage(lines.filter((line) => line.estimateId === id).map((line) => ({ ...line, quantity: Number(line.quantity) }))));
  }

  /** UAT 4.6: the latest issued version's estimate and wording, so PMCM's next version starts from it. */
  async proposalDraftSource(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismProposalDraftSource | null> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'proposal draft', eventId);
    const version = await this.prisma.opsProposalVersion.findFirst({ where: { eventId, status: 'issued' }, orderBy: { versionNumber: 'desc' }, include: { costEstimate: { include: { lines: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } } } } });
    if (!version) return null;
    const toDraftLine = (line: { category: string; description: string; quantity: Prisma.Decimal; unitAmount: number }) => ({ category: line.category, description: line.description, quantity: Number(line.quantity), unitAmount: line.unitAmount });
    const alternative = version.alternativeCostEstimateId
      ? await this.prisma.opsCostEstimate.findFirst({ where: { id: version.alternativeCostEstimateId, eventId }, include: { lines: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } } })
      : null;
    const optionB = alternative ? { costEstimateId: alternative.id, totalAmount: alternative.totalAmount, lines: alternative.lines.map(toDraftLine) } : null;
    return {
      versionNumber: version.versionNumber,
      title: version.title,
      summary: version.summary,
      budgetAmount: version.costEstimate.budgetAmount,
      notes: version.costEstimate.notes,
      lines: version.costEstimate.lines.map(toDraftLine),
      optionB,
      packageOverrideReason: version.packageOverrideReason,
    };
  }

  async getLatestIssuedProposal(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismEventProposalResponse> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System, OpsUserRole.Client], 'proposal', eventId);
    // A client owns an event through its inquiry's primary contact email, so the inquiry must be loaded.
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId }, include: { inquiry: { select: { email: true } } } });
    if (!event) throw new NotFoundException('Event not found');
    await this.access.requireCanReadEvent(actor, event, 'proposal');
    if (actor.role === OpsUserRole.Client && !isClientPortalOpen(event.clientPortalStatus)) return { proposal: null };
    const version = await this.prisma.opsProposalVersion.findFirst({ where: { eventId, status: 'issued' }, orderBy: { versionNumber: 'desc' } });
    if (!version?.issuedAt) return { proposal: null };
    const decider = { name: event.clientName, isYou: isPrimaryClientContact(actor.email, event.inquiry.email) };
    const packages = await this.proposalPackages(version.costEstimateId, version.alternativeCostEstimateId);
    return { proposal: { id: version.id, eventId, versionNumber: version.versionNumber, title: version.title, summary: version.summary, totalAmount: version.totalAmount, alternativeTotalAmount: version.alternativeTotalAmount ?? null, revisionNote: version.revisionNote, issuedAt: version.issuedAt.toISOString(), clientStatus: parseClientProposalStatus(event.proposalClientStatus), decider, packages } };
  }

  async issueProposalVersion(eventId: string, input: IssueProposalVersionInput, actor: ResolvedEventOpsActor, verified: PrismVerifiedEventActor): Promise<PrismProposalVersion> {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'issue proposal', eventId);
    const issued = await this.prisma.$transaction(async (tx) => {
      const event = await tx.opsEvent.findUnique({ where: { id: eventId } });
      if (!event) throw new NotFoundException('Event not found');
      await this.access.requireCanReadEvent(actor, event, 'issue proposal');
      const replayed = await this.findIssuedByKey(tx, eventId, input);
      if (replayed) return { version: replayed };
      if (event.archived || event.clientPortalStatus === 'locked' || event.eventDate <= new Date()) throw new BadRequestException('Proposals can only be issued before event day while the event is unlocked');
      // An approval is tied to one issued version; a silent replacement would leave "approved" on a proposal the client never saw.
      if (event.proposalClientStatus === 'approved') throw new BadRequestException('The client has approved this proposal. Record a scope change instead of issuing a new version.');
      const estimate = await tx.opsCostEstimate.findFirst({ where: { id: input.costEstimateId, eventId }, include: { lines: true } });
      if (!estimate) throw new BadRequestException('Cost estimate is not available for this event');
      const packages = await this.resolvePackageOption(tx, eventId, input);
      const previous = await tx.opsProposalVersion.findFirst({ where: { eventId }, orderBy: { versionNumber: 'desc' } });
      const versionNumber = (previous?.versionNumber ?? 0) + 1;
      if (previous) await tx.opsProposalVersion.update({ where: { id: previous.id }, data: { status: 'superseded' } });
      const issuedAt = new Date();
      const version = await tx.opsProposalVersion.create({ data: { id: `proposal_${randomUUID()}`, eventId, costEstimateId: estimate.id, versionNumber, title: input.title, summary: input.summary, totalAmount: estimate.totalAmount, ...packages, revisionNote: input.revisionNote, status: 'issued', issuedAt } });
      const reviewStateUpdated = await this.proposalReviewOwner.updateProposalReview({
        eventId,
        expectedRevisionCount: event.proposalRevisionCount,
        nextStatus: 'pending',
        nextRevisionCount: event.proposalRevisionCount,
        reviewedAt: null,
        reviewedBy: null,
      }, { prisma: tx, correlationId: `proposal:${eventId}`, actorId: actor.id });
      if (reviewStateUpdated !== 1) throw new BadRequestException('Proposal review state changed while issuing this version');
      // The client reviews an issued proposal document, so the version and its document are issued together or not at all.
      const document = await this.documentVault.registerDocument({
        eventId,
        documentKind: 'proposal',
        logicalTarget: { kind: 'proposal_version', id: version.id },
        fileName: `${proposalDocumentName(versionNumber, input.title)}.pdf`,
        status: 'issued',
        verifiedActor: verified,
      }, { prisma: tx, correlationId: version.id, actorId: actor.id });
      await this.attachProposalPdf(actor, eventId, document.id, version, event.eventName, await this.proposalPackages(version.costEstimateId, version.alternativeCostEstimateId, tx), { prisma: tx, correlationId: version.id, actorId: actor.id });
      await writeAudit(this.audit, eventId, actor.email ?? actor.name, 'Issued proposal version', { actorRole: actor.role, actionType: 'create', category: 'events', affectedType: 'proposal_version', affectedId: version.id, metadata: { versionNumber, costEstimateId: estimate.id, totalAmount: estimate.totalAmount, idempotencyKey: input.idempotencyKey ?? null, title: input.title, summary: input.summary, revisionNote: input.revisionNote, policy: { issuedVersionsImmutable: PROPOSAL_LIFECYCLE_POLICY.issuedVersionsImmutable, versionNumbering: PROPOSAL_LIFECYCLE_POLICY.versionNumbering, revisionMode: PROPOSAL_LIFECYCLE_POLICY.revisionMode, revisionsAllowed: PROPOSAL_LIFECYCLE_POLICY.revisionsAllowed } } }, { prisma: tx, correlationId: version.id, actorId: actor.id });
      return { version, documentId: document.id, eventName: event.eventName, totalAmount: estimate.totalAmount };
    }, { isolationLevel: 'Serializable' });
    return this.mapProposalVersion(issued.version);
  }

  /** FR-62: Option B must be another estimate of this event; a fixed single budget needs PMCM's reason for two packages. */
  private async resolvePackageOption(tx: Prisma.TransactionClient, eventId: string, input: IssueProposalVersionInput) {
    if (!input.alternativeCostEstimateId) return { alternativeCostEstimateId: null, alternativeTotalAmount: null, packageOverrideReason: null };
    if (input.alternativeCostEstimateId === input.costEstimateId) throw new BadRequestException('Option B must be a different cost estimate');
    const alternative = await tx.opsCostEstimate.findFirst({ where: { id: input.alternativeCostEstimateId, eventId }, select: { id: true, totalAmount: true } });
    if (!alternative) throw new BadRequestException('Option B cost estimate is not available for this event');
    const briefing = await tx.opsBriefing.findFirst({ where: { eventId }, orderBy: { submittedAt: 'desc' }, select: { budgetRange: true } });
    if (proposalPackageLimit(briefing?.budgetRange) === 1 && !input.packageOverrideReason) {
      throw new BadRequestException('The briefing names one fixed budget, so the proposal offers one package; give a reason to offer two');
    }
    return { alternativeCostEstimateId: alternative.id, alternativeTotalAmount: alternative.totalAmount, packageOverrideReason: input.packageOverrideReason ?? null };
  }

  /** The version an earlier request with this key issued, or null. The same key with other content is refused. */
  private async findIssuedByKey(tx: Prisma.TransactionClient, eventId: string, input: IssueProposalVersionInput) {
    const key = input.idempotencyKey;
    if (!key) return null;
    const prior = await tx.opsAuditLog.findFirst({
      where: { eventId, affectedType: 'proposal_version', metadata: { path: ['idempotencyKey'], equals: key } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { affectedId: true, metadata: true },
    });
    if (!prior?.affectedId) return null;
    const issued = (prior.metadata ?? {}) as { costEstimateId?: string; title?: string; summary?: string; revisionNote?: string };
    const sameContent = issued.costEstimateId === input.costEstimateId && issued.title === input.title && issued.summary === input.summary && issued.revisionNote === input.revisionNote;
    if (!sameContent) throw new BadRequestException('This idempotency key was already used to issue a different proposal. Use a new key for changed content.');
    const version = await tx.opsProposalVersion.findFirst({ where: { id: prior.affectedId, eventId } });
    if (!version) throw new BadRequestException('The proposal version recorded for this idempotency key is no longer available.');
    return version;
  }

  private async attachProposalPdf(
    actor: ResolvedEventOpsActor,
    eventId: string,
    documentId: string,
    version: { id: string; versionNumber: number; title: string; summary: string; revisionNote: string; issuedAt: Date | null },
    eventName: string,
    packages: PrismProposalPackage[],
    context: PrismTransactionContext,
  ) {
    const pdf = renderProposalPdf({ eventName, versionNumber: version.versionNumber, title: version.title, summary: version.summary, revisionNote: version.revisionNote, packages, issuedAt: version.issuedAt ?? new Date() });
    const file = await this.storeProposalPdf(actor, eventId, version.id, pdf, version.versionNumber, context);
    if (!file.storageKey) throw new ServiceUnavailableException('Proposal PDF storage is unavailable');
    await this.documentVault.attachStoredFile({ eventId, documentId, storageBucket: 'document-vault', storageKey: file.storageKey, mimeType: 'application/pdf', sizeBytes: file.sizeBytes, generatedFileName: file.fileName }, context);
  }

  /** Store the client copy before the issuing transaction commits. */
  private async storeProposalPdf(actor: ResolvedEventOpsActor, eventId: string, versionId: string, pdf: Uint8Array, versionNumber: number, context: PrismTransactionContext) {
    const fileName = `proposal-v${versionNumber}.pdf`;
    const file = { fileName, sizeBytes: pdf.byteLength, storageKey: '' };
    if (!this.storageObjectService) throw new ServiceUnavailableException('Proposal PDF storage is unavailable');
    const storageActor = { ...actor, eventId, explicit: true };
    const stored = await this.storageObjectService.requestUpload({
      eventId,
      ownerRecordType: 'proposal_version',
      ownerRecordId: versionId,
      logicalTarget: `proposal-version:${versionId}`,
      usage: 'event_deliverable',
      fileName,
      contentType: 'application/pdf',
      declaredByteSize: pdf.byteLength,
      checksumSha256: createHash('sha256').update(pdf).digest('hex'),
      actor: storageActor,
      context,
    });
    if (stored.status === 'stored') return { ...file, storageKey: stored.object.providerObjectKey ?? '' };
    if (stored.status !== 'ready') throw new ServiceUnavailableException('Proposal PDF storage is unavailable');
    const confirmed = await this.storageObjectService.confirmUpload({
      objectId: stored.object.id,
      checksumSha256: stored.object.checksumSha256,
      byteSize: pdf.byteLength,
      bytes: pdf,
      actor: storageActor,
      context,
    });
    return { ...file, storageKey: confirmed.providerObjectKey ?? stored.object.providerObjectKey ?? '' };
  }

  private mapEstimate(value: Prisma.OpsCostEstimateGetPayload<{ include: { lines: true } }>): PrismCostEstimate { return { id: value.id, eventId: value.eventId, budgetAmount: value.budgetAmount, totalAmount: value.totalAmount, alignment: value.totalAmount <= value.budgetAmount ? 'within_budget' : 'over_budget', status: parseCostEstimateStatus(value.status), notes: value.notes, createdAt: value.createdAt.toISOString(), lines: value.lines.map((line) => ({ id: line.id, category: line.category, description: line.description, quantity: Number(line.quantity), unitAmount: line.unitAmount, totalAmount: line.totalAmount, sourceLineId: line.sourceLineId })) }; }

  private mapProposalVersion(value: { id: string; eventId: string; versionNumber: number; title: string; summary: string; costEstimateId: string; totalAmount: number; status: string; revisionNote: string; issuedAt: Date | null }): PrismProposalVersion {
    return { ...value, status: parseProposalVersionStatus(value.status), issuedAt: value.issuedAt?.toISOString() ?? null };
  }
}

function parseProposalVersionStatus(status: string): PrismProposalVersion['status'] {
  if (status === 'draft' || status === 'issued' || status === 'superseded') return status;
  throw new Error(`Unexpected proposal version status: ${status}`);
}

function parseCostEstimateStatus(status: string): PrismCostEstimate['status'] {
  if (status === 'draft' || status === 'approved') return status;
  throw new Error(`Unexpected cost estimate status: ${status}`);
}

function parseClientProposalStatus(status: string | null | undefined): 'pending' | 'approved' | 'revision_requested' {
  return status === 'approved' || status === 'revision_requested' ? status : 'pending';
}

/** Titles can contain path separators, which the document vault would read as a folder prefix. */
function proposalDocumentName(versionNumber: number, title: string) {
  return `Proposal v${versionNumber} - ${title.replace(/[\\/]+/g, '-').trim().slice(0, 80)}`;
}
