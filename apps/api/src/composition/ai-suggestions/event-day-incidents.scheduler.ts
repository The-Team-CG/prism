import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventDayIncidentsService } from './event-day-incidents.service';
import { runEachJob } from './scheduled-jobs';
import { isBackgroundJobDisabled } from '@prism/kernel/shared';

const EVERY_MINUTE_MS = 60_000;

@Injectable()
export class EventDayIncidentsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventDayIncidentsScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly incidents: EventDayIncidentsService) {}

  onModuleInit() {
    if (isBackgroundJobDisabled('ai-event-day')) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, EVERY_MINUTE_MS);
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
        ['late-supplier check', () => this.incidents.proposeForLateSuppliers(now)],
        ['unanswered escalation', () => this.incidents.escalateUnanswered(now)],
        ['check-back', () => this.incidents.checkBack(now)],
      ]);
    } finally {
      this.running = false;
    }
  }
}
