import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const SCHEDULERS = [
  ['event-day checks', '../dist/apps/api/src/composition/ai-suggestions/event-day-incidents.scheduler.js', 'EventDayIncidentsScheduler'],
  ['small jobs', '../dist/apps/api/src/composition/ai-suggestions/small-jobs.scheduler.js', 'SmallJobsScheduler'],
  ['hourly checks', '../dist/apps/api/src/composition/ai-suggestions/itil-practices.scheduler.js', 'ItilPracticesScheduler'],
];

function assertNotProduction(env) {
  if (env.NODE_ENV?.trim().toLowerCase() === 'production') throw new Error('Running P.R.I.S.M checks on demand is disabled in production.');
}

async function createChecksContext() {
  const { NestFactory } = await import('@nestjs/core');
  const appModule = await import('../dist/apps/api/src/app.module.js');
  const AppModule = appModule.AppModule ?? appModule.default?.AppModule;
  const context = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const schedulers = await Promise.all(SCHEDULERS.map(async ([name, path, exportName]) => {
    const loaded = await import(path);
    return [name, context.get(loaded[exportName] ?? loaded.default?.[exportName])];
  }));
  return { schedulers, close: () => context.close() };
}

export async function runPrismChecks({ env = process.env, createContext = createChecksContext, log = console.log } = {}) {
  assertNotProduction(env);
  const context = await createContext();
  try {
    for (const [name, scheduler] of context.schedulers) {
      await scheduler.tick(new Date());
      log(`P.R.I.S.M ${name} ran`);
    }
  } finally {
    await context.close();
  }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  runPrismChecks().then(() => process.exit(0), (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
