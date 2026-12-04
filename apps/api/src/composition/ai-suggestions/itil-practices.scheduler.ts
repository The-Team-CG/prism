import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { RepeatProblemsService } from './repeat-problems.service';
import { RiskCheckService } from './risk-check.service';
import { StageTargetsService } from './stage-targets.service';
import { ChangeImpactService } from './change-impact.service';

const EVERY_HOUR_MS = 60 * 60_000;

@Injectable()
export class ItilPracticesScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ItilPracticesScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly repeatProblems: RepeatProblemsService,
    private readonly riskCheck: RiskCheckService,
    private readonly stageTargets: StageTargetsService,
    private readonly changeImpact: ChangeImpactService,
  ) {}

  onModuleInit() {
    if (process.env.PRISM_DISABLE_AI_PRACTICES === '1') return;
    this.timer = setInterval(() => {
      void this.tick();
    }, EVERY_HOUR_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await this.repeatProblems.suggestSupplierProblems(now);
      await this.riskCheck.suggestRiskLevels(now);
      await this.stageTargets.suggestInquiryNotes(now);
      await this.changeImpact.suggestChangeReviews(now);
    } catch (error) {
      this.logger.warn(`ITIL practices run skipped: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
