import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@prism/kernel/database';
import { LessonsReadModelsService } from './lessons-read-models.service';

const databaseUrl = process.env.P0_TEST_DATABASE_URL;
const pmcm = { id: 'pmcm_1', role: 'pmcm-admin', name: 'Joy', explicit: true, verified: true } as const;

describe.skipIf(!databaseUrl)('lessons search against PostgreSQL', () => {
  let prisma: PrismaClient;
  let pool: Pool;
  let service: LessonsReadModelsService;
  const id = (prefix: string) => `${prefix}_${randomUUID()}`;

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (url.hostname !== '127.0.0.1' || url.port !== '55437' || url.pathname !== '/prism_p0') {
      throw new Error('P0_TEST_DATABASE_URL must target the isolated 127.0.0.1:55437/prism_p0 database');
    }
    pool = new Pool({ connectionString: databaseUrl, ssl: false, max: 2 });
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    await prisma.$connect();
    service = new LessonsReadModelsService(prisma as PrismaService, { requireActorRole: vi.fn(async () => undefined) } as never);
  });

  afterAll(async () => { await prisma?.$disconnect(); await pool?.end(); });

  async function closedEvent(eventName: string, eventType: string, insight: { summary: string; highlights: string[]; risks: string[] }, issues = '') {
    const eventId = id('lesson_evt');
    const inquiryId = id('lesson_inq');
    await prisma.opsEvent.create({ data: {
      id: eventId, clientName: 'Lesson client', eventName, eventType, eventDate: new Date('2026-10-01T10:00:00Z'), status: 'closed',
      inquiry: { create: { id: inquiryId, clientName: 'Lesson client', email: `${inquiryId}@lessons.test`, eventName, clientType: 'Corporate', eventDate: new Date('2026-10-01T10:00:00Z') } },
    } });
    await prisma.opsEventInsight.create({ data: {
      id: id('lesson_ins'), eventId, summary: insight.summary, highlights: insight.highlights,
      risks: insight.risks.map((title) => ({ title, severity: 'medium', status: 'closed' })),
    } });
    if (issues) {
      await prisma.opsEventWrapUp.create({ data: {
        id: id('lesson_wrap'), eventId, activatedAt: new Date('2026-10-02T00:00:00Z'), deadlineAt: new Date('2026-10-07T00:00:00Z'),
        sections: { issues: { status: 'complete', evidence: issues, completedAt: null } },
      } });
    }
    return eventId;
  }

  it('finds past events by the words in their insight and wrap-up notes, marks the matches, and filters by kind of event', async () => {
    const gala = await closedEvent('Harbor Gala', 'Gala Dinner', { summary: 'Smooth program overall.', highlights: ['Guests praised the string quartet'], risks: ['Generator backup'] },
      'Guests queued 40 minutes at registration; open a second registration desk next time.');
    const launch = await closedEvent('Product Launch', 'Product Launch', { summary: 'Registration ran long because of badge printing.', highlights: [], risks: [] });
    const summit = await closedEvent('Team Summit', 'Corporate', { summary: 'Catering ran out of vegetarian meals.', highlights: [], risks: [] });
    const ours = new Set([gala, launch, summit]);
    const found = async (query: Parameters<LessonsReadModelsService['search']>[0]) => (await service.search(query, pmcm)).items.filter((item) => ours.has(item.eventId));

    const desk = await found({ q: 'registration desk' });
    expect(desk.map((item) => item.eventId)).toEqual([gala]);
    expect(desk[0]).toMatchObject({ eventName: 'Harbor Gala', category: 'gala', highlights: ['Guests praised the string quartet'], risks: ['Generator backup'] });
    expect(desk[0].snippet).toContain('<<registration>>');

    expect((await found({ q: 'registration' })).map((item) => item.eventId).sort()).toEqual([gala, launch].sort());
    expect((await found({ q: 'registration', category: 'gala' })).map((item) => item.eventId)).toEqual([gala]);
    expect(await found({ q: 'fireworks' })).toEqual([]);
    expect((await found({ category: 'corporate' })).map((item) => item.eventId)).toEqual([summit]);
  });
});
