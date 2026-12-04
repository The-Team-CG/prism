import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItilPracticesScheduler } from './itil-practices.scheduler';

function practices() {
  return {
    repeatProblems: { suggestSupplierProblems: vi.fn(async () => 0) },
    riskCheck: { suggestRiskLevels: vi.fn(async () => 0) },
    stageTargets: { suggestInquiryNotes: vi.fn(async () => 0) },
    changeImpact: { suggestChangeReviews: vi.fn(async () => 0) },
  };
}

function scheduler(jobs: ReturnType<typeof practices>) {
  return new ItilPracticesScheduler(jobs.repeatProblems as never, jobs.riskCheck as never, jobs.stageTargets as never, jobs.changeImpact as never);
}

describe('ItilPracticesScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('runs every check even when an earlier one fails', async () => {
    const jobs = practices();
    jobs.repeatProblems.suggestSupplierProblems.mockRejectedValueOnce(new Error('database timeout'));
    jobs.riskCheck.suggestRiskLevels.mockRejectedValueOnce(new Error('database timeout'));

    await scheduler(jobs).tick(new Date('2026-12-05T02:00:00.000Z'));

    expect(jobs.stageTargets.suggestInquiryNotes).toHaveBeenCalledTimes(1);
    expect(jobs.changeImpact.suggestChangeReviews).toHaveBeenCalledTimes(1);
  });

  it('checks a minute after the API starts, then hourly, unless PRISM_DISABLE_AI_PRACTICES is set', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T02:00:00.000Z'));
    const jobs = practices();
    const running = scheduler(jobs);
    running.onModuleInit();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(jobs.riskCheck.suggestRiskLevels).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    running.onModuleDestroy();
    expect(jobs.riskCheck.suggestRiskLevels).toHaveBeenCalledTimes(2);

    vi.stubEnv('PRISM_DISABLE_AI_PRACTICES', '1');
    const disabled = practices();
    scheduler(disabled).onModuleInit();
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
    expect(disabled.riskCheck.suggestRiskLevels).not.toHaveBeenCalled();
  });
});
