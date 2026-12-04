import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventDayIncidentsScheduler } from './event-day-incidents.scheduler';

function incidents() {
  return { proposeForLateSuppliers: vi.fn(async () => 0), escalateUnanswered: vi.fn(async () => 0), checkBack: vi.fn(async () => 0) };
}

describe('EventDayIncidentsScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('still escalates and checks back when spotting late suppliers fails', async () => {
    const jobs = incidents();
    jobs.proposeForLateSuppliers.mockRejectedValueOnce(new Error('database timeout'));
    const scheduler = new EventDayIncidentsScheduler(jobs as never);

    await scheduler.tick(new Date('2026-12-05T06:00:00.000Z'));

    expect(jobs.escalateUnanswered).toHaveBeenCalledTimes(1);
    expect(jobs.checkBack).toHaveBeenCalledTimes(1);
  });

  it('skips a tick while the previous one is still running', async () => {
    const jobs = incidents();
    let release: () => void = () => undefined;
    jobs.proposeForLateSuppliers.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(0); }));
    const scheduler = new EventDayIncidentsScheduler(jobs as never);

    const first = scheduler.tick();
    await scheduler.tick();
    release();
    await first;

    expect(jobs.proposeForLateSuppliers).toHaveBeenCalledTimes(1);
  });

  it('runs every minute unless PRISM_DISABLE_AI_EVENT_DAY_JOB is set, and stops on shutdown', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T06:00:00.000Z'));
    const jobs = incidents();
    const scheduler = new EventDayIncidentsScheduler(jobs as never);
    scheduler.onModuleInit();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(jobs.proposeForLateSuppliers).toHaveBeenCalledTimes(1);
    scheduler.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(jobs.proposeForLateSuppliers).toHaveBeenCalledTimes(1);

    vi.stubEnv('PRISM_DISABLE_AI_EVENT_DAY_JOB', '1');
    const disabled = incidents();
    new EventDayIncidentsScheduler(disabled as never).onModuleInit();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(disabled.proposeForLateSuppliers).not.toHaveBeenCalled();
  });
});
