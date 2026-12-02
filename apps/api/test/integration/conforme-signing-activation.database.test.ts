import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@prism/kernel/database';
import { WorkflowCommandService, OpsUserRole } from '@prism/kernel/event-core';
import type { PrismVerifiedEventActor } from '@prism/types';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { ConformeSigningService } from '../../src/modules/event-lifecycle/application/onboarding/conforme-signing.service';
import { InquiriesService } from '../../src/modules/event-lifecycle/application/onboarding/inquiries.service';

const databaseUrl = process.env.P0_TEST_DATABASE_URL?.trim();
const live = Boolean(databaseUrl && /^postgresql:\/\/[^@]+@127\.0\.0\.1:55437\/prism_p0(?:\?|$)/.test(databaseUrl));
if (databaseUrl && !live) throw new Error('P0_TEST_DATABASE_URL must target 127.0.0.1:55437/prism_p0');

function verifiedActor(id: string, role: OpsUserRole, name: string, email: string): PrismVerifiedEventActor {
  return { sessionId: 'session_test',
    id, actorId: id, role, actorRole: role, name, actorName: name, email, actorEmail: email,
    expiresAt: '2099-01-01',
  };
}

describe.skipIf(!live)('conforme signing activation against PostgreSQL', () => {
  it('opens a limited portal on acceptance, waits for the approved proposal, and unlocks it when the client signs the version PMCM prepared and signed; a retry is idempotent', async () => {
    const url = databaseUrl!;
    process.env.P0_TEST_DATABASE_URL = url;
    process.env.DATABASE_URL = url;
    process.env.PRISMA_DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.DB_SSL = 'false';

    const prisma = new PrismaService();
    const suffix = randomUUID().replaceAll('-', '');
    const inquiryId = `conforme_activation_inquiry_${suffix}`;
    const clientEmail = `${suffix}@example.test`;
    const pmcm = verifiedActor(`pmcm_${suffix}`, OpsUserRole.PmcmAdmin, 'Portal Test PMCM', 'portal-test-pmcm@example.test');
    const client = verifiedActor(`client_${suffix}`, OpsUserRole.Client, 'Portal Test Client', clientEmail);
    const wrongClient = verifiedActor(`wrong_client_${suffix}`, OpsUserRole.Client, 'Wrong Client', `wrong-${suffix}@example.test`);
    const audit = { write: async () => undefined };
    const notifications = { write: async () => undefined };

    try {
      await prisma.opsInquiry.create({ data: {
        id: inquiryId, clientName: 'Portal Test Client', companyName: 'Test Company', email: clientEmail,
        normalizedEmail: clientEmail, eventName: 'Portal Conforme Event', eventDate: new Date('2031-04-18T09:00:00.000Z'),
        eventType: 'Corporate', clientType: 'corporate', status: 'pending',
      } });

      // The client invitation goes out when PMCM accepts the inquiry. The port records each call, so signing below can prove it adds none.
      const provision = vi.fn(async (_input: unknown) => ({ outcome: 'invited' as const, sentAt: '2031-04-01T00:00:00.000Z', expiresAt: '2031-04-08T00:00:00.000Z' }));
      const accountProvisioning = { provision };
      const inquiries = new InquiriesService(prisma, audit, notifications, new WorkflowCommandService(), accountProvisioning, { client: 'https://client.example.test', supplier: 'https://supplier.example.test', event: 'https://event.example.test' });
      const commercial = {
        approvedPackage: async () => ({ versionNumber: 1, title: 'Event management', option: null, package: { total: 100_000, categories: [{ category: 'Event management', subtotal: 100_000, items: [{ description: 'Crew', quantity: 6 }] }] } }),
        payTo: async () => [{ label: 'BDO current account', details: '00 143 802 4101' }],
      };
      const signing = new ConformeSigningService(prisma, inquiries, commercial, audit, notifications);
      const acceptor = { id: pmcm.id, name: pmcm.name, role: pmcm.role, email: pmcm.email, explicit: true, verified: true } as ResolvedEventOpsActor;
      const prepareInput = { vatEnabled: true, notes: [], approver: { mark: { kind: 'typed' as const, name: 'Portal PMCM' }, title: 'CEO' } };

      await inquiries.updateInquiryStatus(inquiryId, { status: 'accepted' }, acceptor);
      expect(provision).toHaveBeenCalledOnce();
      expect(provision).toHaveBeenCalledWith(expect.objectContaining({ email: clientEmail, role: 'client', source: 'inquiry_acceptance', sourceId: inquiryId, actor: { id: pmcm.id, name: pmcm.name, role: pmcm.role } }));
      const accepted = await prisma.opsInquiry.findUniqueOrThrow({ where: { id: inquiryId } });
      expect(accepted).toMatchObject({ status: 'accepted', portalInvitationStatus: 'sent', conformeSignedAt: null });
      // Acceptance opens the briefing-and-proposal portal; the conforme waits for the client's approved proposal.
      expect(await prisma.opsEvent.findFirstOrThrow({ where: { inquiryId } })).toMatchObject({ clientPortalStatus: 'limited' });
      await expect(signing.prepare(inquiryId, prepareInput, pmcm)).rejects.toThrow('The conforme comes after the proposal');
      await prisma.opsEvent.updateMany({ where: { inquiryId }, data: { proposalClientStatus: 'approved' } });
      const prepared = await signing.prepare(inquiryId, prepareInput, pmcm);
      expect(prepared).toMatchObject({ status: 'awaiting_client', document: { kind: 'quotation', total: 112_000 } });
      const signInput = {
        mark: { kind: 'typed' as const, name: 'Portal Test Client' }, representativeName: 'Portal Test Client', designation: 'Director', companyAddress: 'Test Company, Taguig City',
        executionId: prepared.id, templateVersion: prepared.templateVersion, documentSha256: prepared.documentSha256,
      };

      await expect(signing.signForClient(signInput, wrongClient, {})).rejects.toThrow('not linked to the verified client account');
      await expect(signing.signForClient({ ...signInput, documentSha256: '0'.repeat(64) }, client, {})).rejects.toThrow('displayed conforme version has changed');
      expect(await prisma.opsEvent.findFirstOrThrow({ where: { inquiryId } })).toMatchObject({ clientPortalStatus: 'limited' });

      // The stored document hashes the same after the jsonb round trip, so the client's signature is accepted.
      const completed = await signing.signForClient(signInput, client, { ip: '127.0.0.1', userAgent: 'portal-integration-test' });
      expect(completed.status).toBe('completed');
      expect(completed.signatures.map((signature) => signature.actorRole).sort()).toEqual(['client', 'pmcm']);
      const event = await prisma.opsEvent.findFirstOrThrow({ where: { inquiryId } });
      expect(event).toMatchObject({ clientPortalStatus: 'unlocked', archived: false, contractSubtotal: 100_000, contractVatAmount: 12_000, contractTotal: 112_000 });
      expect(await prisma.opsEvent.count({ where: { inquiryId } })).toBe(1);
      expect(await prisma.opsPostEventDocument.count({ where: { eventId: event.id } })).toBe(2);

      const inquiry = await prisma.opsInquiry.findUniqueOrThrow({ where: { id: inquiryId } });
      expect(inquiry.conformeSignedAt).toBeInstanceOf(Date);
      expect(inquiry.portalActivatedAt).toBeInstanceOf(Date);
      // Signing leaves the invitation fields as acceptance set them and adds no provisioning call.
      expect(inquiry).toMatchObject({ portalInvitationStatus: 'sent', portalInvitationSentAt: accepted.portalInvitationSentAt, portalInvitationExpiresAt: accepted.portalInvitationExpiresAt });
      expect(provision).toHaveBeenCalledOnce();

      await expect(signing.prepare(inquiryId, prepareInput, pmcm)).rejects.toThrow('already has a signed conforme');
      await signing.signForClient(signInput, client, {});
      expect(await prisma.opsConformeSignature.count({ where: { executionId: prepared.id } })).toBe(2);
    } finally {
      await prisma.opsEvent.deleteMany({ where: { inquiryId } });
      await prisma.opsInquiry.deleteMany({ where: { id: inquiryId } });
      await prisma.$disconnect();
    }
  }, 30000);
});
