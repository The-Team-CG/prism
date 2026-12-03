import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventDayIncidentsService } from './event-day-incidents.service';

const EVERY_MINUTE_MS = 60_000;

@Injectable()
export class EventDayIncidentsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventDayIncidentsScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly incidents: EventDayIncidentsService) {}

  onModuleInit() {
    if (process.env.PRISM_DISABLE_AI_EVENT_DAY_JOB === '1') return;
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
      await this.incidents.proposeForLateSuppliers(now);
      await this.incidents.escalateUnanswered(now);
      await this.incidents.checkBack(now);
    } catch (error) {
      this.logger.warn(`Event-day suggestion run skipped: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
