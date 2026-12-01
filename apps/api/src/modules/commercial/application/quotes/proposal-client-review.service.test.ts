import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OpsUserRole } from '@prism/kernel/event-core';
import { ProposalClientReviewService } from './proposal-client-review.service';
import { ProposalReviewOwnerService } from '@prism/contexts/event-lifecycle';
import { CommercialFactsReaderService } from '@prism/contexts/read-models/commercial-facts-reader';

const primary = { id: 'client_1', role: OpsUserRole.Client, name: 'Ana Reyes', email: 'ana@ayala.test', explicit: true };
const otherClient = { id: 'client_2', role: OpsUserRole.Client, name: 'Other', email: 'other@ayala.test', explicit: true };

function createAccessPolicy() {
  return {
    requireActorRole: async (actor: { role: string }, roles: string[], resource: string) => {
      if (!roles.includes(actor.role)) throw new ForbiddenException(`${actor.role} cannot access ${resource}`);
    },
  };
}

function createPrisma() {
  const event = {
    id: 'evt_1',
    inquiryId: 'inq_1',
    clientName: 'Ayala',
    eventName: 'Forum',
    eventDate: new Date('2026-06-18'),
    status: 'planning',
    clientPortalStatus: 'unlocked',
    readiness: 'ready',
    archived: false,
    floorPlanStatus: 'not_started',
    floorPlanId: null,
    proposalClientStatus: 'pending',
    proposalRevisionCount: 0,
    proposalReviewedAt: null,
    proposalReviewedBy: null,
    floorPlanDrafts: [],
    inquiry: { email: 'ana@ayala.test' },
  };
  const auditWriter = { write: vi.fn(async () => undefined) };
  const documentVault = {
    findEligibleReference: vi.fn(async () => ({
      id: 'doc_proposal', eventId: 'evt_1', kind: 'proposal' as const, status: 'issued', fileName: 'proposal.pdf',
    })),
  };
  const proposalReviewOwner = new ProposalReviewOwnerService();
  const transactionEventRead = vi.fn(async () => event);
  // The latest issued version; alternativeCostEstimateId makes it a two-package (Option A/B) proposal.
  const proposalVersion: { id: string; alternativeCostEstimateId: string | null; approvedOption: string | null } = { id: 'pv_1', alternativeCostEstimateId: null, approvedOption: null };
  const opsProposalVersion = {
    findFirst: async () => proposalVersion,
    update: async ({ data }: { data: Record<string, unknown> }) => Object.assign(proposalVersion, data),
  };
  const prisma = {
      opsEvent: {
        findUnique: async (): Promise<typeof event | null> => event,
        update: async ({ data }: { data: Record<string, unknown> }) => {
          Object.assign(event, data);
          return event;
        },
      },
      opsDocument: { findFirst: async () => ({ id: 'doc_proposal' }) },
      opsAuditLog: { findFirst: async () => null, findMany: async () => [] },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => callback({
        $queryRaw: async () => [],
        opsEvent: {
          findUnique: transactionEventRead,
          updateMany: async ({ data }: { data: Record<string, unknown> }) => { Object.assign(event, data); return { count: 1 }; },
          findUniqueOrThrow: async () => event,
        },
        opsDocument: { findFirst: async () => ({ id: 'doc_proposal' }) },
        opsAuditLog: { findFirst: async () => null, findMany: async () => [] },
        opsProposalVersion,
      }),
  };
  const commercialFactsReader = new CommercialFactsReaderService(prisma as never);
  return { event, auditWriter, documentVault, proposalReviewOwner, commercialFactsReader, transactionEventRead, prisma, proposalVersion, opsProposalVersion };
}

describe('ProposalClientReviewService', () => {
  it('rejects a non-primary client contact', async () => {
    const fake = createPrisma();
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    await expect(service.review('evt_1', { action: 'approve' }, otherClient)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects a PMCM actor from the client review path', async () => {
    const fake = createPrisma();
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    await expect(
      service.review('evt_1', { action: 'approve' }, { ...primary, role: OpsUserRole.PmcmAdmin, email: 'mys@pmcm.test' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lets the primary contact approve once', async () => {
    const fake = createPrisma();
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    const reviewed = await service.review('evt_1', { action: 'approve', idempotencyKey: 'k1' }, primary);
    expect(reviewed.proposalClientStatus).toBe('approved');
    expect(fake.transactionEventRead).toHaveBeenCalled();
  });

  it('records the package approved: Option A or B on a two-package proposal, which needs the choice (UAT 5.1)', async () => {
    const twoPackages = createPrisma();
    twoPackages.proposalVersion.alternativeCostEstimateId = 'ce_b';
    const service = new ProposalClientReviewService(twoPackages.prisma as never, createAccessPolicy() as never, twoPackages.auditWriter as never, twoPackages.documentVault as never, twoPackages.proposalReviewOwner, twoPackages.commercialFactsReader);
    await expect(service.review('evt_1', { action: 'approve', idempotencyKey: 'no-choice' }, primary)).rejects.toThrow(/Option A or Option B/);
    await service.review('evt_1', { action: 'approve', option: 'B', idempotencyKey: 'chose-b' }, primary);
    expect(twoPackages.proposalVersion.approvedOption).toBe('B');

    const onePackage = createPrisma();
    const single = new ProposalClientReviewService(onePackage.prisma as never, createAccessPolicy() as never, onePackage.auditWriter as never, onePackage.documentVault as never, onePackage.proposalReviewOwner, onePackage.commercialFactsReader);
    await expect(single.review('evt_1', { action: 'approve', option: 'B', idempotencyKey: 'no-b' }, primary)).rejects.toThrow(/one package/);
    await single.review('evt_1', { action: 'approve', idempotencyKey: 'only-a' }, primary);
    expect(onePackage.proposalVersion.approvedOption).toBe('A');
  });

  it('returns not found for a missing event', async () => {
    const fake = createPrisma();
    fake.prisma.opsEvent.findUnique = async () => null;
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    await expect(service.review('missing', { action: 'approve' }, primary)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects locked, archived, or unissued proposals', async () => {
    const fake = createPrisma();
    fake.event.clientPortalStatus = 'locked';
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    await expect(service.review('evt_1', { action: 'approve' }, primary)).rejects.toBeInstanceOf(BadRequestException);
    fake.event.clientPortalStatus = 'unlocked';
    fake.event.archived = true;
    await expect(service.review('evt_1', { action: 'approve' }, primary)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('keeps the revision reason in the atomic audit record', async () => {
    const fake = createPrisma();
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    await service.review('evt_1', { action: 'request_revision', revisionNote: 'Please clarify the venue option', idempotencyKey: 'k2' }, primary);
    expect(fake.auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({ affectedId: 'k2', metadata: expect.objectContaining({ revisionNote: 'Please clarify the venue option' }) }), expect.anything());
  });

  it('rejects a compare-and-swap loser without writing an audit record', async () => {
    const fake = createPrisma();
    fake.prisma.$transaction = async (callback: (tx: any) => Promise<unknown>) => callback({
      $queryRaw: async () => [],
      opsAuditLog: { findFirst: async () => null, findMany: async () => [] },
      opsEvent: { findUnique: async () => fake.event, updateMany: async () => ({ count: 0 }), findUniqueOrThrow: async () => fake.event },
      opsDocument: { findFirst: async () => ({ id: 'doc_proposal' }) },
      opsProposalVersion: fake.opsProposalVersion,
    });
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    await expect(service.review('evt_1', { action: 'approve', idempotencyKey: 'race' }, primary)).rejects.toBeInstanceOf(BadRequestException);
    expect(fake.auditWriter.write).not.toHaveBeenCalled();
  });

  it('rejects an idempotency key reused with a different note or actor', async () => {
    const fake = createPrisma();
    fake.prisma.opsAuditLog.findFirst = (async () => ({ metadata: { action: 'request_revision', revisionNote: 'original', actorEmail: primary.email } })) as never;
    fake.prisma.$transaction = async (callback: (tx: any) => Promise<unknown>) => callback({
      $queryRaw: async () => [],
      opsAuditLog: { findFirst: fake.prisma.opsAuditLog.findFirst },
      opsEvent: { findUnique: async () => fake.event, findUniqueOrThrow: async () => fake.event },
      opsDocument: { findFirst: async () => ({ id: 'doc_proposal' }) },
      opsProposalVersion: fake.opsProposalVersion,
    });
    const service = new ProposalClientReviewService(fake.prisma as never, createAccessPolicy() as never, fake.auditWriter as never, fake.documentVault as never, fake.proposalReviewOwner, fake.commercialFactsReader);
    await expect(service.review('evt_1', { action: 'request_revision', revisionNote: 'changed', idempotencyKey: 'same' }, primary)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.review('evt_1', { action: 'request_revision', revisionNote: 'original', idempotencyKey: 'same' }, { ...otherClient, email: primary.email })).rejects.toBeInstanceOf(BadRequestException);
  });
});
