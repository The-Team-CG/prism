import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import { OpsUserRole } from '@prism/kernel/event-core';
import type { PrismVerifiedEventActor } from '@prism/types';
import { InquiryDetailCorrectionsService } from './inquiry-detail-corrections.service';

const url = process.env.P0_TEST_DATABASE_URL;
const enabled = Boolean(url && new URL(url).hostname === '127.0.0.1' && new URL(url).port === '55437' && new URL(url).pathname === '/prism_p0');
const prefix = `p0_detail_${randomUUID()}`;
const ids = { open: `${prefix}_open`, accepted: `${prefix}_accepted` };

const actor = (role: string) => ({
  id: `${prefix}_actor`, actorId: `${prefix}_actor`, role, actorRole: role, email: 'pmcm@example.test', actorEmail: 'pmcm@example.test',
  name: 'Mara PMCM', actorName: 'Mara PMCM', expiresAt: '2099-01-01T00:00:00.000Z', sessionId: `${prefix}_session`,
}) as unknown as PrismVerifiedEventActor;

describe.skipIf(!enabled)('inquiry detail corrections on PostgreSQL', () => {
  let prisma: PrismaService;
  let service: InquiryDetailCorrectionsService;
  const audit = { write: vi.fn(async () => undefined) };

  beforeAll(async () => {
    for (const variable of ['SUPABASE_DB_URL', 'DATABASE_URL', 'PRISMA_DATABASE_URL', 'DIRECT_URL']) process.env[variable] = url;
    process.env.DB_SSL = 'false';
    prisma = new PrismaService();
    await prisma.$connect();
    service = new InquiryDetailCorrectionsService(prisma, audit);
    const base = { clientName: prefix, email: `${prefix}@example.test`, normalizedEmail: `${prefix}@example.test`, eventName: 'Leadership summit', eventDate: new Date('2051-03-14'), clientType: 'Corporate', source: 'Other', message: 'Need staging' };
    await prisma.opsInquiry.create({ data: { ...base, id: ids.open, expectedGuests: 200, phone: '0917 123 4567', budgetRange: 'PHP 500k-1M' } });
    await prisma.opsInquiry.create({ data: { ...base, id: ids.accepted, status: 'accepted' } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.opsInquiryDetailChange.deleteMany({ where: { inquiryId: { in: Object.values(ids) } } });
    await prisma.opsInquiry.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.$disconnect();
  });

  it('corrects a detail, keeps what the client first sent in the history and audits the change', async () => {
    const pmcm = actor(OpsUserRole.PmcmAdmin);
    await service.correct(ids.open, { field: 'eventDate', value: '2026-03-14', reason: 'Client confirmed by phone: typo in the year' }, pmcm);
    await service.correct(ids.open, { field: 'expectedGuests', value: '250', reason: 'Client added a second team' }, pmcm);
    await service.correct(ids.open, { field: 'budgetRange', value: '', reason: 'Client is still checking with finance' }, pmcm);

    const saved = await prisma.opsInquiry.findUniqueOrThrow({ where: { id: ids.open } });
    expect(saved.eventDate.toISOString().slice(0, 10)).toBe('2026-03-14');
    expect(saved.expectedGuests).toBe(250);
    expect(saved.budgetRange).toBeNull();
    expect(saved.message).toBe('Need staging');

    const history = await service.history(ids.open, pmcm);
    expect(history.map(({ field, fromValue, toValue, changedBy }) => ({ field, fromValue, toValue, changedBy }))).toEqual(expect.arrayContaining([
      { field: 'eventDate', fromValue: '2051-03-14', toValue: '2026-03-14', changedBy: 'Mara PMCM' },
      { field: 'expectedGuests', fromValue: '200', toValue: '250', changedBy: 'Mara PMCM' },
      { field: 'budgetRange', fromValue: 'PHP 500k-1M', toValue: '', changedBy: 'Mara PMCM' },
    ]));
    expect(audit.write).toHaveBeenCalledWith(expect.objectContaining({ affectedId: ids.open, metadata: expect.objectContaining({ field: 'eventDate', reason: 'Client confirmed by phone: typo in the year' }) }), expect.anything());
  });

  it('refuses unchanged values, decided inquiries and anyone outside PMCM', async () => {
    const pmcm = actor(OpsUserRole.PmcmAdmin);
    await expect(service.correct(ids.open, { field: 'phone', value: '0917 123 4567', reason: 'Same' }, pmcm)).rejects.toThrow('unchanged');
    await expect(service.correct(ids.accepted, { field: 'expectedGuests', value: '90', reason: 'Late change' }, pmcm)).rejects.toThrow('decided');
    await expect(service.correct(ids.open, { field: 'phone', value: '0999', reason: 'Mine' }, actor(OpsUserRole.Client))).rejects.toThrow('Only PMCM');
    await expect(service.history(ids.open, actor(OpsUserRole.Client))).rejects.toThrow('Only PMCM');
  });
});
