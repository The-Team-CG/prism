import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function browserExecution(args) {
  const options = args.filter(arg => arg.startsWith('--server='));
  if (options.length > 1) throw new Error('Provide one browser server mode.');
  const server = options[0]?.slice('--server='.length) ?? 'production';
  if (!['production', 'development'].includes(server)) throw new Error('Browser server mode must be production or development.');
  if (server === 'production' && args.includes('--skip-build')) throw new Error('Production acceptance always builds the portals from the current source.');
  return { server, playwrightArgs: args.filter(arg => !arg.startsWith('--server=') && arg !== '--skip-build'),
    buildApi: !args.includes('--skip-build') };
}

export function portalEnvironment(env, server) {
  if (!['production', 'development'].includes(server)) throw new Error('Unknown portal server mode.');
  // CI typechecks every portal and builds it for deployment with the type check, so acceptance builds skip that pass.
  return { ...env, NODE_ENV: server, PRISM_VERCEL_SERVICES: '', PRISM_DOCKER_STANDALONE: '', PRISM_NEXT_SKIP_TYPECHECK: server === 'production' ? '1' : '' };
}

export function browserTimingScope(playwrightArgs, sample = '1') {
  const projects = [];
  let completeSuite = true;
  for (let index = 0; index < playwrightArgs.length; index += 1) {
    const arg = playwrightArgs[index];
    if (arg.startsWith('--project=')) projects.push(arg.slice('--project='.length));
    else if (arg === '--project') projects.push(playwrightArgs[++index]);
    else completeSuite = false;
  }
  if (projects.some(project => !['desktop', 'mobile'].includes(project))) completeSuite = false;
  const project = new Set(projects).size === 1 ? projects[0] : 'all';
  const iteration = Number(sample);
  if (!Number.isInteger(iteration) || iteration < 1 || iteration > 5) throw new Error('Invalid browser comparison sample.');
  return { project, sample: iteration, completeSuite };
}

/** The route sweeps carry this tag; they are the longest tests, so they get their own jobs per viewport. */
export const ROUTES_TAG = '@routes';
/** PMCM's route sweep, the longest of them, also carries this one and runs in a job of its own. */
export const EVENT_ROUTES_TAG = '@event-routes';
/** Journey jobs per viewport in a single production sample. */
export const JOURNEY_SHARDS = 3;

/**
 * One production sample (pull requests and the nightly run) splits each viewport across runners: PMCM's route sweep in
 * one job, the other route sweeps in another, the tablet sweep in a third, and the journeys in JOURNEY_SHARDS shards. The parts select every test exactly
 * once. Each job builds the same source from the shared build cache. Comparisons and development runs keep one
 * complete suite per viewport and job. `saveCache` names the one job that saves the warmed portal build cache.
 */
export function browserJobMatrix({ server = 'production', repetitions = 1, tablet = true } = {}) {
  const count = Number(repetitions);
  if (!['production', 'development', 'compare'].includes(server) || !Number.isInteger(count) || count < 1 || count > 5) {
    throw new Error('Choose a supported browser mode and one to five repetitions.');
  }
  const include = [];
  if (server === 'production' && count === 1) {
    for (const project of ['desktop', 'mobile']) {
      include.push({ server, project, sample: 1, part: 'PMCM routes', args: `--project=${project} --grep ${EVENT_ROUTES_TAG}`, saveCache: project === 'desktop' });
      include.push({ server, project, sample: 1, part: 'routes', args: `--project=${project} --grep ${ROUTES_TAG} --grep-invert ${EVENT_ROUTES_TAG}`, saveCache: false });
      if (project === 'mobile' && tablet) include.push({ server, project, sample: 1, part: 'tablet routes', args: '--project=tablet', saveCache: false });
      for (let shard = 1; shard <= JOURNEY_SHARDS; shard += 1) {
        include.push({ server, project, sample: 1, part: `journeys ${shard}/${JOURNEY_SHARDS}`, args: `--project=${project} --grep-invert ${ROUTES_TAG} --shard=${shard}/${JOURNEY_SHARDS}`, saveCache: false });
      }
    }
    return { include };
  }
  for (let sample = 1; sample <= count; sample += 1) {
    // Alternate submission order. Each sample still runs on fresh, separate runners.
    const modes = server === 'compare' ? (sample % 2 ? ['development', 'production'] : ['production', 'development']) : [server];
    for (const mode of modes) for (const project of ['desktop', 'mobile']) include.push({ server: mode, project, sample, part: '', args: `--project=${project}`, saveCache: false });
  }
  return { include };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Manual runs keep the desktop and mobile suites they compare; the report-only tablet sweep joins pull requests and the nightly run.
  const matrix = browserJobMatrix({ server: process.env.BROWSER_COMPARISON_SERVER || 'production', repetitions: process.env.BROWSER_COMPARISON_RUNS || 1,
    tablet: process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify(matrix)}\n`);
  console.log(JSON.stringify(matrix));
}
