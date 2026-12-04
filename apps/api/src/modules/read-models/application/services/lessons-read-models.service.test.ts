import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { OpsUserRole } from '@prism/kernel/event-core';
import { LessonsReadModelsService } from './lessons-read-models.service';

describe('LessonsReadModelsService', () => {
  it('is for PMCM admins only, so coordinators, clients and suppliers are refused before any read', async () => {
    const policy = {
      requireActorRole: async (actor: { role: string }, roles: string[]) => {
        if (!roles.includes(actor.role)) throw new ForbiddenException('Not allowed');
      },
    };
    const service = new LessonsReadModelsService({} as never, policy as never);

    for (const role of [OpsUserRole.Coordinator, OpsUserRole.Client, OpsUserRole.Supplier]) {
      await expect(service.search({ q: 'registration' }, { role, name: 'Someone', explicit: true })).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('lists the latest reports of one kind of event when there is nothing to search for, three highlights and risks each', async () => {
    const insight = (eventId: string, eventType: string) => ({
      eventId, summary: `${eventId} summary`, highlights: ['a', 'b', 'c', 'd'], risks: [{ title: 'Rain' }, { severity: 'high' }, { title: 'Power' }],
      event: { eventName: eventId, eventType, eventDate: new Date('2026-10-01T10:00:00.000Z') },
    });
    const findMany = async () => [insight('evt_gala', 'Gala Dinner'), insight('evt_summit', 'Corporate')];
    const service = new LessonsReadModelsService({ opsEventInsight: { findMany } } as never, { requireActorRole: async () => undefined } as never);

    expect(await service.search({ category: 'gala' }, { role: OpsUserRole.PmcmAdmin, name: 'Joy', explicit: true })).toEqual({ items: [{
      eventId: 'evt_gala', eventName: 'evt_gala', eventDate: '2026-10-01T10:00:00.000Z', category: 'gala', summary: 'evt_gala summary',
      snippet: null, highlights: ['a', 'b', 'c'], risks: ['Rain', 'Power'],
    }] });
  });
});
