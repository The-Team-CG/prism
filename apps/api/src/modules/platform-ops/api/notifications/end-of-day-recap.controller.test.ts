import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EndOfDayRecapController } from './end-of-day-recap.controller';

function verified(role: string, email: string) {
  return { id: `${role}-1`, actorId: `${role}-1`, role, actorRole: role, email, actorEmail: email, name: 'Someone', actorName: 'Someone' } as never;
}

describe('EndOfDayRecapController', () => {
  it('sends the recap to the signed-in PMCM admin only, and refuses every other role', async () => {
    const sendNow = vi.fn(async (recipient: string) => ({ status: 'queued' as const, day: '2026-12-02', actions: 4, recipient }));
    const controller = new EndOfDayRecapController({ sendNow } as never, new EventAccessPolicyService({ write: vi.fn(), recordIntegrityIncident: vi.fn() } as never));

    await expect(controller.sendNow(verified('pmcm-admin', 'myra@pmcm.test'))).resolves.toMatchObject({ recipient: 'myra@pmcm.test' });
    for (const role of ['coordinator', 'client', 'supplier', 'system']) {
      await expect(controller.sendNow(verified(role, 'other@example.test'))).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(sendNow).toHaveBeenCalledOnce();
  });
});
