import { afterEach, describe, expect, it, vi } from 'vitest';
import { SmallJobsScheduler } from './small-jobs.scheduler';

describe('SmallJobsScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('reminds and follows up every five minutes, survives a failed run, and stays off with PRISM_DISABLE_AI_SMALL_JOBS', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T02:00:00.000Z'));
    const jobs = { remindSuppliersAwaitingQuotes: vi.fn(async () => ({ ranOnItsOwn: 0, askedFirst: 0 })) };
    const followUps = { checkBack: vi.fn(async () => 0) };
    jobs.remindSuppliersAwaitingQuotes.mockRejectedValueOnce(new Error('database timeout'));
    const scheduler = new SmallJobsScheduler(jobs as never, followUps as never);
    scheduler.onModuleInit();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    scheduler.onModuleDestroy();
    expect(jobs.remindSuppliersAwaitingQuotes).toHaveBeenCalledTimes(2);
    expect(followUps.checkBack).toHaveBeenCalledTimes(2);

    vi.stubEnv('PRISM_DISABLE_AI_SMALL_JOBS', '1');
    const disabled = { remindSuppliersAwaitingQuotes: vi.fn() };
    new SmallJobsScheduler(disabled as never, followUps as never).onModuleInit();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(disabled.remindSuppliersAwaitingQuotes).not.toHaveBeenCalled();
  });
});
