import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventClosureService } from './event-closure.service';
import { isBackgroundJobDisabled } from '@prism/kernel/shared';

@Injectable()
export class EventWrapUpReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventWrapUpReminderScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly eventClosureService: EventClosureService) {}

  onModuleInit() {
    if (isBackgroundJobDisabled('wrap-up-reminder')) return;
    this.timer = setInterval(() => {
      this.eventClosureService.runWrapUpReminderSweep().catch((error: unknown) => {
        this.logger.warn(`Wrap-up reminder sweep skipped: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, 60_000);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
