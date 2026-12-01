import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InquiryTriageService } from './inquiry-triage.service';

/** UAT 12.4: a new inquiry's AI score shows within 30 seconds, so new inquiries are checked every 10 seconds. */
const SWEEP_INTERVAL_MS = 10_000;

@Injectable()
export class InquiryAutoTriageScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InquiryAutoTriageScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly triage: InquiryTriageService) {}

  onModuleInit() {
    if (['1', 'true'].includes(process.env.PRISM_DISABLE_INQUIRY_AUTO_TRIAGE_JOB ?? '')) return;
    this.timer = setInterval(() => void this.tick(), SWEEP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.triage.triageNewInquiries();
    } catch (error) {
      this.logger.warn(`Automatic inquiry triage sweep failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
