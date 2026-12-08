import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConformeBillingService } from './conforme-billing.service';
import { isBackgroundJobDisabled } from '@prism/kernel/shared';

@Injectable()
export class ConformeBillingScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ConformeBillingScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly conformeBilling: ConformeBillingService) {}

  onModuleInit() {
    if (isBackgroundJobDisabled('conforme-billing')) return;
    this.timer = setInterval(() => void this.tick(), 60_000);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.conformeBilling.issuePending();
      await this.conformeBilling.issuePendingPostEvent();
    } catch (error) {
      this.logger.warn(`Conforme billing sweep skipped: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
