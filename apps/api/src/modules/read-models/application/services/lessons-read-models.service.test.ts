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
});
