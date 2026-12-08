import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { runEachJob } from './scheduled-jobs';
import { FollowUpsService } from './follow-ups.service';
import { SmallJobsService } from './small-jobs.service';
import { isBackgroundJobDisabled } from '@prism/kernel/shared';

const EVERY_FIVE_MINUTES_MS = 5 * 60_000;

@Injectable()
export class SmallJobsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmallJobsScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly smallJobs: SmallJobsService,
    private readonly followUps: FollowUpsService,
  ) {}

  onModuleInit() {
    if (isBackgroundJobDisabled('ai-small-jobs')) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, EVERY_FIVE_MINUTES_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await runEachJob(this.logger, [
        ['quote reminders', () => this.smallJobs.remindSuppliersAwaitingQuotes(now)],
        ['follow-ups', () => this.followUps.checkBack(now)],
      ]);
    } finally {
      this.running = false;
    }
  }
}
