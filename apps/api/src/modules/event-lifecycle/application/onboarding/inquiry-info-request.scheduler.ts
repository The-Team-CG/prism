import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { isBackgroundJobDisabled } from '@prism/kernel/shared';
import { InquiryInfoRequestsService } from './inquiry-info-requests.service';

@Injectable()
export class InquiryInfoRequestScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InquiryInfoRequestScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly requests: InquiryInfoRequestsService) {}

  onModuleInit() {
    if (isBackgroundJobDisabled('inquiry-question-reminder')) return;
    this.timer = setInterval(() => {
      this.requests.sweep().catch((error: unknown) => {
        this.logger.warn(`Inquiry question reminder sweep skipped: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, 15 * 60_000);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
