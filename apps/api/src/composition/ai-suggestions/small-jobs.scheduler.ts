import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SmallJobsService } from './small-jobs.service';

const EVERY_FIVE_MINUTES_MS = 5 * 60_000;

@Injectable()
export class SmallJobsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmallJobsScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly smallJobs: SmallJobsService) {}

  onModuleInit() {
    if (process.env.PRISM_DISABLE_AI_SMALL_JOBS === '1') return;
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
      await this.smallJobs.remindSuppliersAwaitingQuotes(now);
    } catch (error) {
      this.logger.warn(`Small jobs run skipped: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
