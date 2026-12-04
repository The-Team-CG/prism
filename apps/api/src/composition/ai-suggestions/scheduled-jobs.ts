import type { Logger } from '@nestjs/common';

export type ScheduledJob = readonly [name: string, run: () => Promise<unknown>];

export async function runEachJob(logger: Pick<Logger, 'warn'>, jobs: readonly ScheduledJob[]): Promise<void> {
  for (const [name, run] of jobs) {
    try {
      await run();
    } catch (error) {
      logger.warn(`P.R.I.S.M ${name} skipped this run: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
