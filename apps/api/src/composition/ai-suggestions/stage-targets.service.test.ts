import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { AiActionSteps } from './ai-action-steps';
import { memoryStore } from './ai-suggestions.test-support';
import { StageTargetsService } from './stage-targets.service';

const now = new Date('2026-12-05T02:00:00.000Z');
const pmcm = { id: 'usr_joy', name: 'Joy', role: 'pmcm-admin', email: 'joy@example.test' } as ResolvedEventOpsActor;
const inquiry = { inquiryId: 'inq_1', clientName: 'Ana Cruz', eventName: 'Cruz Corp launch', createdAt: new Date('2026-12-03T20:00:00.000Z') };

describe('StageTargetsService', () => {
  it('asks PMCM first, once per inquiry past its 24-hour reply target', async () => {
    const store = memoryStore();
    const reads = { findInquiriesAwaitingReply: vi.fn(async () => [inquiry]) };
    const service = new StageTargetsService(store, reads as never);

    expect(await service.suggestInquiryNotes(now)).toBe(1);
    expect(await service.suggestInquiryNotes(now)).toBe(0);
    expect(reads.findInquiriesAwaitingReply).toHaveBeenCalledWith(expect.objectContaining({ createdBefore: new Date('2026-12-04T02:00:00.000Z') }));
    expect([...store.suggestions.values()][0]).toMatchObject({
      status: 'pending_human_approval', changeType: 'normal', eventId: null,
      proposedActions: [{ kind: 'tell_client_still_reviewing', inquiryId: 'inq_1', clientName: 'Ana Cruz', replyBy: '2026-12-06T02:00:00.000Z' }],
    });
  });
});

describe('telling a client PMCM is still reviewing', () => {
  const action = { kind: 'tell_client_still_reviewing' as const, inquiryId: 'inq_1', clientName: 'Ana Cruz', eventName: 'Cruz Corp launch', replyBy: '2026-12-06T02:00:00.000Z' };

  function steps(email: string | null) {
    const notifications = { write: vi.fn(async () => undefined) };
    const practices = { findNewInquiryEmail: vi.fn(async () => email) };
    return { run: new AiActionSteps({} as never, {} as never, {} as never, {} as never, {} as never, {} as never, practices as never, notifications as never, {} as never), notifications };
  }

  it('emails the client the holding note once', async () => {
    const { run, notifications } = steps('ana@example.test');

    await run.run(action, pmcm);

    expect(notifications.write).toHaveBeenCalledWith(expect.objectContaining({
      recipient: 'ana@example.test',
      channel: 'email',
      idempotencyKey: 'inquiry-still-reviewing:inq_1',
      message: 'Thank you for your inquiry for Cruz Corp launch. PMCM is still reviewing it and will reply by Sunday, December 6 at 10:00 AM.',
    }), undefined);
  });

  it('sends nothing once PMCM has replied to the inquiry', async () => {
    const { run, notifications } = steps(null);

    await expect(run.run(action, pmcm)).rejects.toBeInstanceOf(BadRequestException);
    expect(notifications.write).not.toHaveBeenCalled();
  });
});
