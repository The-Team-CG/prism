import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { RepeatProblemsService } from './repeat-problems.service';
import { RiskCheckService } from './risk-check.service';
import { StageTargetsService } from './stage-targets.service';
import { ChangeImpactService } from './change-impact.service';
import { runEachJob } from './scheduled-jobs';
import { isBackgroundJobDisabled } from '@prism/kernel/shared';

const EVERY_HOUR_MS = 60 * 60_000;
export const FIRST_CHECK_AFTER_START_MS = 60_000;

@Injectable()
export class ItilPracticesScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ItilPracticesScheduler.name);
  private timer?: NodeJS.Timeout;
  private firstRun?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly repeatProblems: RepeatProblemsService,
    private readonly riskCheck: RiskCheckService,
    private readonly stageTargets: StageTargetsService,
    private readonly changeImpact: ChangeImpactService,
  ) {}

  onModuleInit() {
    if (isBackgroundJobDisabled('ai-practices')) return;
    this.firstRun = setTimeout(() => {
      void this.tick();
    }, FIRST_CHECK_AFTER_START_MS);
    this.firstRun.unref?.();
    this.timer = setInterval(() => {
      void this.tick();
    }, EVERY_HOUR_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.firstRun) clearTimeout(this.firstRun);
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await runEachJob(this.logger, [
        ['repeat-problem check', () => this.repeatProblems.suggestSupplierProblems(now)],
        ['risk check', () => this.riskCheck.suggestRiskLevels(now)],
        ['reply-target check', () => this.stageTargets.suggestInquiryNotes(now)],
        ['change-impact check', () => this.changeImpact.suggestChangeReviews(now)],
      ]);
    } finally {
      this.running = false;
    }
  }
}
