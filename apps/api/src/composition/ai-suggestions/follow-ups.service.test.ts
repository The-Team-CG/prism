import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { AI_STAGE_TARGETS_FEATURE, type AiAction } from '@prism/types';
import { AiSuggestionService } from './ai-suggestion.service';
import { memoryStore } from './ai-suggestions.test-support';
import { FollowUpsService } from './follow-ups.service';
import { SmallJobsService } from './small-jobs.service';

const now = new Date('2026-12-05T02:00:00.000Z');
const due = new Date('2026-12-05T09:00:00.000Z');
const maxine: ResolvedEventOpsActor = { id: 'usr_1', role: 'pmcm-admin', name: 'Maxine', email: 'maxine@pmcm.test', explicit: true, verified: true };

function setup(answers: { quoteAt?: Date | null; inquiryAt?: Date | null } = {}) {
  const store = memoryStore();
  const steps = { run: vi.fn(async () => null) };
  const access = { requireActorRole: vi.fn(async () => undefined) };
  const suggestions = new AiSuggestionService(store, {} as never, { write: vi.fn() } as never, access as never, steps as never, {} as never);
  const quoteReads = {
    findQuotesAwaitingReply: vi.fn(async () => [{ requestId: 'qr_1', eventId: 'evt_1', supplierName: 'Hapag Kitchen', category: 'Catering', dueDate: due }]),
    findQuoteRequestSupplierEmail: vi.fn(),
    findFirstQuoteAt: vi.fn(async () => answers.quoteAt ?? null),
  };
  const practiceReads = { findInquiryAnsweredAt: vi.fn(async () => answers.inquiryAt ?? null) };
  const settings = { read: vi.fn(async () => ({ standardChanges: true, askFirst: new Set<string>(), pausedEventIds: new Set<string>() })) };
  const smallJobs = new SmallJobsService(store, settings as never, quoteReads as never, suggestions);
  const followUps = new FollowUpsService(store, quoteReads as never, practiceReads as never);
  return { store, suggestions, smallJobs, followUps };
}

describe('P.R.I.S.M follow-ups', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('checks at the quote due time whether the reminded supplier quoted in time', async () => {
    const onTime = setup({ quoteAt: new Date('2026-12-05T06:00:00.000Z') });
    await onTime.smallJobs.remindSuppliersAwaitingQuotes(now);
    const [reminder] = [...onTime.store.suggestions.values()];
    expect(reminder.verifyAt).toEqual(due);

    expect(await onTime.followUps.checkBack(new Date('2026-12-05T08:00:00.000Z'))).toBe(0);
    expect(await onTime.followUps.checkBack(due)).toBe(1);
    expect(reminder.verifiedOutcome).toBe('quote_on_time');

    const late = setup({ quoteAt: new Date('2026-12-05T10:00:00.000Z') });
    await late.smallJobs.remindSuppliersAwaitingQuotes(now);
    await late.followUps.checkBack(due);
    expect([...late.store.suggestions.values()][0].verifiedOutcome).toBe('quote_missed');
  });

  it('checks at the promised reply time whether PMCM answered the client after a still-reviewing email', async () => {
    const tell: AiAction = { kind: 'tell_client_still_reviewing', inquiryId: 'inq_1', clientName: 'Anthony Torres', eventName: 'Northwind Summit', replyBy: '2026-12-06T02:00:00.000Z' };
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    const run = async (inquiryAt: Date | null) => {
      const { store, suggestions, followUps } = setup({ inquiryAt });
      const id = (await store.createSuggestion({
        sourceKey: 'inquiry-reply:inq_1', eventId: null, featureName: AI_STAGE_TARGETS_FEATURE, changeType: 'normal',
        proposedActions: [tell], expiresAt: new Date('2026-12-05T14:00:00.000Z'), facts: {}, requestedBy: 'P.R.I.S.M',
      }))!;
      await suggestions.approve(id, { skippedSteps: [] }, maxine);
      await followUps.checkBack(new Date(tell.replyBy));
      return store.suggestions.get(id)!.verifiedOutcome;
    };

    expect(await run(new Date('2026-12-05T20:00:00.000Z'))).toBe('replied_on_time');
    expect(await run(null)).toBe('reply_missed');
  });
});
