import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import { OpsUserRole } from '@prism/kernel/event-core';
import type { PrismVerifiedEventActor } from '@prism/types';
import { InquiryInfoRequestsService } from './inquiry-info-requests.service';

const url = process.env.P0_TEST_DATABASE_URL;
const enabled = Boolean(url && new URL(url).hostname === '127.0.0.1' && new URL(url).port === '55437' && new URL(url).pathname === '/prism_p0');
const prefix = `p0_questions_${randomUUID()}`;
const ids = { open: `${prefix}_open`, decided: `${prefix}_decided`, stale: `${prefix}_stale` };
const HOUR_MS = 3_600_000;

const actor = (role: string) => ({
  id: `${prefix}_actor`, actorId: `${prefix}_actor`, role, actorRole: role, email: 'pmcm@example.test', actorEmail: 'pmcm@example.test',
  name: 'Mara PMCM', actorName: 'Mara PMCM', expiresAt: '2099-01-01T00:00:00.000Z', sessionId: `${prefix}_session`,
}) as unknown as PrismVerifiedEventActor;

describe.skipIf(!enabled)('asking the client on PostgreSQL', () => {
  let prisma: PrismaService;
  let service: InquiryInfoRequestsService;
  const audit = { write: vi.fn(async () => undefined) };
  const notifications = { write: vi.fn(async (_input: { recipient: string; message: string; idempotencyKey?: string }) => undefined) };
  const pmcm = actor(OpsUserRole.PmcmAdmin);

  function lastLink() {
    const calls = notifications.write.mock.calls;
    const message = calls[calls.length - 1]?.[0].message ?? '';
    return message.match(/token=([\w-]+)/)?.[1] ?? '';
  }

  beforeAll(async () => {
    for (const variable of ['SUPABASE_DB_URL', 'DATABASE_URL', 'PRISMA_DATABASE_URL', 'DIRECT_URL']) process.env[variable] = url;
    process.env.DB_SSL = 'false';
    prisma = new PrismaService();
    await prisma.$connect();
    service = new InquiryInfoRequestsService(prisma, audit, notifications, { client: 'https://client.example.test' } as never);
    const base = { clientName: 'Ana Cruz', email: `${prefix}@example.test`, normalizedEmail: `${prefix}@example.test`, eventName: 'Leadership summit', eventDate: new Date('2051-03-14'), clientType: 'Corporate', source: 'Other', message: 'Need staging' };
    await prisma.opsInquiry.create({ data: { ...base, id: ids.open, expectedGuests: 200 } });
    await prisma.opsInquiry.create({ data: { ...base, id: ids.decided, status: 'accepted' } });
    await prisma.opsInquiry.create({ data: { ...base, id: ids.stale } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.opsInquiryInfoRequest.deleteMany({ where: { inquiryId: { in: Object.values(ids) } } });
    await prisma.opsInquiryDetailChange.deleteMany({ where: { inquiryId: { in: Object.values(ids) } } });
    await prisma.opsInquiry.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.$disconnect();
  });

  it('emails the client a link, takes their answers onto the inquiry and tells PMCM', async () => {
    const asked = await service.ask(ids.open, { fields: ['eventDate', 'expectedGuests', 'budgetRange'], note: 'Is 2051 right?' }, pmcm);
    expect(asked).toMatchObject({ status: 'open', askedBy: 'Mara PMCM', fields: ['eventDate', 'expectedGuests', 'budgetRange'] });
    expect(notifications.write).toHaveBeenLastCalledWith(expect.objectContaining({ recipient: `${prefix}@example.test`, message: expect.stringContaining('Is 2051 right?') }), expect.anything());
    const token = lastLink();

    const questions = await service.questions(token);
    expect(questions).toMatchObject({ eventName: 'Leadership summit', status: 'open', current: { eventDate: '2051-03-14', expectedGuests: '200', budgetRange: '' } });

    await expect(service.answer(token, { answers: { eventDate: '2020-01-01' }, message: '' })).rejects.toThrow('today onward');
    const answered = await service.answer(token, { answers: { eventDate: '2027-03-14', expectedGuests: '200', budgetRange: 'PHP 500k-1M' }, message: 'Sorry, typo.' });
    expect(answered.status).toBe('answered');

    const saved = await prisma.opsInquiry.findUniqueOrThrow({ where: { id: ids.open } });
    expect(saved.eventDate.toISOString().slice(0, 10)).toBe('2027-03-14');
    expect(saved.budgetRange).toBe('PHP 500k-1M');
    const changes = await prisma.opsInquiryDetailChange.findMany({ where: { inquiryId: ids.open }, take: 10 });
    expect(changes.map(({ field, changedBy }) => ({ field, changedBy }))).toEqual(expect.arrayContaining([
      { field: 'eventDate', changedBy: 'Client' },
      { field: 'budgetRange', changedBy: 'Client' },
    ]));
    expect(changes).toHaveLength(2);
    expect(notifications.write).toHaveBeenLastCalledWith(expect.objectContaining({ message: expect.stringContaining('left a message') }), expect.anything());
    expect((await service.list(ids.open, pmcm))[0]).toMatchObject({ status: 'answered', answerMessage: 'Sorry, typo.' });
    await expect(service.answer(token, { answers: {}, message: 'Again' })).rejects.toThrow('already answered');
  });

  it('replaces an open request, lets PMCM withdraw it and closes the link', async () => {
    await service.ask(ids.stale, { fields: ['phone'], note: '' }, pmcm);
    const firstToken = lastLink();
    const second = await service.ask(ids.stale, { fields: [], note: 'Which hotel?' }, pmcm);
    expect((await service.questions(firstToken)).status).toBe('cancelled');
    await service.cancel(ids.stale, second.id, pmcm);
    await expect(service.answer(lastLink(), { answers: {}, message: 'The Peninsula' })).rejects.toThrow('no longer needs');
  });

  it('reminds once after two days, then expires the link', async () => {
    const asked = await service.ask(ids.stale, { fields: ['venueCity'], note: '' }, pmcm);
    const firstToken = lastLink();
    const askedAt = new Date(asked.askedAt).getTime();

    expect(await service.sweep(new Date(askedAt + 47 * HOUR_MS))).toMatchObject({ reminded: 0 });
    expect(await service.sweep(new Date(askedAt + 49 * HOUR_MS))).toMatchObject({ reminded: 1 });
    expect(notifications.write).toHaveBeenLastCalledWith(expect.objectContaining({ message: expect.stringMatching(/^Reminder:/), idempotencyKey: `inquiry-questions-reminder:${asked.id}` }), expect.anything());
    const reminderToken = lastLink();
    expect(reminderToken).not.toBe(firstToken);
    expect((await service.questions(firstToken)).status).toBe('open');
    expect(await service.sweep(new Date(askedAt + 60 * HOUR_MS))).toMatchObject({ reminded: 0 });

    expect(await service.sweep(new Date(askedAt + 15 * 24 * HOUR_MS))).toMatchObject({ expired: 1 });
    await expect(service.answer(reminderToken, { answers: { venueCity: 'Makati' }, message: '' })).rejects.toThrow('expired');
  });

  it('refuses decided inquiries, unknown links and anyone outside PMCM', async () => {
    await expect(service.ask(ids.decided, { fields: ['phone'], note: '' }, pmcm)).rejects.toThrow('decided');
    await expect(service.ask(ids.open, { fields: ['phone'], note: '' }, actor(OpsUserRole.Client))).rejects.toThrow('Only PMCM');
    await expect(service.list(ids.open, actor(OpsUserRole.Client))).rejects.toThrow('Only PMCM');
    await expect(service.questions('A'.repeat(32))).rejects.toThrow('not valid');
  });
});
