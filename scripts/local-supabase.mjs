import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { resolveLivePortSet, normalizeWorktreePath, corsOriginFor, portalUrlsFor, apiUrlFor, publicHostFor } from './prism-ports.mjs';
import { resolveDatabaseUrl } from '../apps/api/src/kernel/database/database-target.ts';
import { startMailpit, stopMailpit } from './local-mailpit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const excludedServices = 'gotrue,realtime,storage-api,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor,studio,postgres-meta,kong,postgrest';
export const LOCAL_STORAGE_BUCKET = 'prism-documents';

export function excludedServicesFor({ storage = false, studio = false } = {}) {
  const started = new Set([
    ...(storage ? ['storage-api', 'kong', 'postgrest'] : []),
    ...(studio ? ['studio', 'postgres-meta', 'kong', 'postgrest'] : []),
  ]);
  return excludedServices.split(',').filter((service) => !started.has(service)).join(',');
}

export function localProject({ worktreeRoot, ports, migrationBase = '' }) {
  const offset = ports.api - 4000;
  if (!Number.isInteger(offset) || offset < 0 || offset > 480 || offset % 10 !== 0) throw new Error('Invalid checkout port slot.');
  const identity = normalizeWorktreePath(worktreeRoot) + (migrationBase ? `\0${migrationBase}` : '');
  const id = `prism-${createHash('sha256').update(identity).digest('hex').slice(0, 12)}`;
  return { id, dbPort: 54322 + offset, apiPort: 54321 + offset, studioPort: 54323 + offset, shadowPort: 54320 + offset, smtpPort: 54324 + offset, poolerPort: 54329 + offset };
}

export function renderConfig(template, project, { storage = false } = {}) {
  const rendered = template.replace('project_id = "prism-local"', `project_id = "${project.id}"`)
    .replace('port = 54321', `port = ${project.apiPort}`)
    .replace('port = 54322', `port = ${project.dbPort}`)
    .replace('shadow_port = 54320', `shadow_port = ${project.shadowPort}`)
    .replace('port = 54323', `port = ${project.studioPort}`)
    .replace('port = 54324', `port = ${project.smtpPort}`)
    .replace('port = 54329', `port = ${project.poolerPort}`);
  return storage ? rendered.replace(/(\[storage\]\r?\nenabled = )false/, '$1true') : rendered;
}

function cli(args, capture = false) {
  const shim = join(root, 'node_modules/supabase/dist/supabase.js');
  if (!existsSync(shim)) throw new Error('Install the pinned Supabase CLI with npm install first.');
  const result = spawnSync(process.execPath, [shim, ...args], { cwd: root, env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
  if (result.error || result.status !== 0) throw new Error(`Local Supabase command failed (${args[0]}). Check Docker and local service logs.`);
  return result.stdout;
}

export function localStorageServiceRoleKey(projectId, inspect = spawnSync) {
  const result = inspect('docker', ['inspect', '--format', '{{json .Config.Env}}', `supabase_storage_${projectId}`], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error || result.status !== 0) return '';
  try {
    const values = JSON.parse(result.stdout);
    if (!Array.isArray(values)) return '';
    const entry = values.find((value) => typeof value === 'string' && value.startsWith('SERVICE_KEY='));
    return entry ? entry.slice('SERVICE_KEY='.length).trim() : '';
  } catch { return ''; }
}

export const LOCAL_AI_ENV_KEYS = ['AI_PROVIDER', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'AI_MODEL', 'AI_MODEL_FAST', 'AI_MODEL_STRONG', 'AI_LIVE_USE_CASES', 'AI_ZDR_CONFIRMED', 'PARE_MODE'];
export const LOCAL_RESEND_ENV_KEYS = ['RESEND_API_KEY', 'PRISM_MAIL_FROM', 'RESEND_WEBHOOK_SECRET'];

export function readApiEnvFile(path = join(root, 'apps/api/.env')) {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
}

export function localIntegrationEnv(apiEnv, { resend = false, mailpit = false } = {}) {
  const pick = (keys) => Object.fromEntries(keys.filter((key) => apiEnv[key]?.trim()).map((key) => [key, apiEnv[key].trim()]));
  const ai = pick(LOCAL_AI_ENV_KEYS);
  if (!resend) return ai;
  if (mailpit) throw new Error('Choose one local mail target: PRISM_LOCAL_RESEND=1 or PRISM_LOCAL_MAILPIT=1.');
  const mail = pick(LOCAL_RESEND_ENV_KEYS);
  if (!mail.RESEND_API_KEY || !mail.PRISM_MAIL_FROM) throw new Error('PRISM_LOCAL_RESEND=1 needs RESEND_API_KEY and PRISM_MAIL_FROM in apps/api/.env.');
  return { ...ai, ...mail, PRISM_MAIL_TRANSPORT: 'resend', PRISM_MAILPIT_URL: '' };
}

export function developmentEnv(url, project, ports, sessionSecret, { storage, mailpit, integrations = {} } = {}) {
  const parsed = new URL(url);
  const env = {
    DATABASE_URL: parsed.href,
    SUPABASE_DB_URL: '', PRISMA_DATABASE_URL: '', DIRECT_URL: '', SHADOW_DATABASE_URL: '',
    PRISM_LOCAL_DEV: '1', PRISM_LOCAL_DATABASE_HOST: parsed.hostname, PRISM_LOCAL_DATABASE_PORT: String(project.dbPort),
    DB_SSL: 'false', DB_SSL_CA_FILE: '', ALLOW_POOLER_FOR_PRISMA: '', NODE_ENV: 'development',
    PRISMA_MIGRATIONS_PATH: '',
    PORT: String(ports.api), CORS_ORIGIN: corsOriginFor(ports),
    NEXT_PUBLIC_API_URL: apiUrlFor(ports),
    NEXT_PUBLIC_CLIENT_ORIGIN: `http://${publicHostFor()}:${ports.client}`,
    ...portalUrlsFor(ports),
    PRISM_MAIL_TRANSPORT: mailpit ? 'mailpit' : 'log',
    PRISM_MAILPIT_URL: mailpit || '',
    ...Object.fromEntries(['client', 'supplier', 'event'].map((app) => [`PRISM_${app.toUpperCase()}_PORTAL_URL`, `http://localhost:${ports[app]}`])),
    PRISM_SESSION_SECRET: sessionSecret, PRISM_SESSION_TTL_SECONDS: '28800', PRISM_TRUST_PROXY: 'false', PARE_MODE: 'mock',
    PRISM_DISABLE_CONFORME_REMINDER_JOB: '1',
    ...integrations,
    ...(storage ? {
      PRISM_STORAGE_PROVIDER: 'supabase',
      PRISM_STORAGE_SUPABASE_URL: storage.url,
      PRISM_STORAGE_SUPABASE_SERVICE_ROLE_KEY: storage.serviceRoleKey,
      PRISM_STORAGE_SUPABASE_BUCKET: LOCAL_STORAGE_BUCKET,
    } : {}),
  };
  resolveDatabaseUrl(env, 'migration');
  return env;
}

async function ensureStorageBucket({ url, serviceRoleKey }) {
  const response = await fetch(`${url}/storage/v1/bucket`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${serviceRoleKey}`, apikey: serviceRoleKey },
    body: JSON.stringify({ id: LOCAL_STORAGE_BUCKET, name: LOCAL_STORAGE_BUCKET, public: false }),
  });
  if (!response.ok && response.status !== 409 && !(await response.text()).includes('already exists')) {
    throw new Error(`Local Supabase Storage rejected the ${LOCAL_STORAGE_BUCKET} bucket (${response.status}).`);
  }
}

function writeEnv(path, env) {
  writeFileSync(path, Object.entries(env).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join('\n') + '\n', { mode: 0o600 });
}

export async function runLocalSupabase(command = 'start') {
  if (command === 'check') {
    if (process.env.PRISM_LOCAL_DEV !== '1') throw new Error('Local database environment was not loaded.');
    resolveDatabaseUrl(process.env, 'migration');
    return;
  }
  const checkout = resolveLivePortSet({ env: {}, cwd: root });
  const appPorts = resolveLivePortSet({ cwd: root }).ports;
  const migrations = readdirSync(join(root, 'apps/api/prisma/migrations'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  if (!migrations.length) throw new Error('No checked-in Prisma migrations found.');
  const project = localProject({ ...checkout, migrationBase: migrations[0] });
  const localRoot = join(root, '.local-dev');
  const workdir = join(localRoot, 'supabase');
  const configPath = join(workdir, 'supabase/config.toml');
  if (command === 'stop') {
    if (existsSync(configPath)) cli(['stop', '--workdir', workdir]);
    stopMailpit(`prism-mailpit-${project.id}`);
    return;
  }
  const previous = existsSync(configPath) ? readFileSync(configPath, 'utf8') : '';
  const previousId = previous.match(/^project_id = "([^"]+)"/m)?.[1];
  if (previousId && previousId !== project.id) {
    if (command !== 'start') throw new Error('Migration baseline changed. Run db:local:start to select its isolated database.');
    cli(['stop', '--workdir', workdir]);
  }
  mkdirSync(dirname(configPath), { recursive: true });
  const storageRequested = process.env.PRISM_LOCAL_SUPABASE_STORAGE === '1';
  const studioRequested = process.env.PRISM_LOCAL_SUPABASE_STUDIO === '1';
  const mailRequested = process.env.PRISM_LOCAL_MAILPIT === '1';
  const apiEnv = readApiEnvFile();
  const integrations = localIntegrationEnv(apiEnv, { resend: [process.env.PRISM_LOCAL_RESEND, apiEnv.PRISM_LOCAL_RESEND].includes('1'), mailpit: mailRequested });
  writeFileSync(configPath, renderConfig(readFileSync(join(root, 'supabase/config.toml'), 'utf8'), project, { storage: storageRequested }));
  if (command === 'start') cli(['start', '--workdir', workdir, '--exclude', excludedServicesFor({ storage: storageRequested, studio: studioRequested })]);
  const status = JSON.parse(cli(['status', '--workdir', workdir, '--output', 'json'], true));
  const databaseUrl = status.DB_URL;
  const secretFile = join(localRoot, `session-secret-${project.id}`);
  if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString('hex'), { mode: 0o600 });
  const serviceRoleKey = status.SERVICE_ROLE_KEY || process.env.PRISM_LOCAL_SUPABASE_SERVICE_ROLE_KEY || (storageRequested ? localStorageServiceRoleKey(project.id) : undefined);
  const storage = storageRequested && status.API_URL && serviceRoleKey ? { url: status.API_URL, serviceRoleKey } : undefined;
  if (storageRequested && !storage) throw new Error('PRISM_LOCAL_SUPABASE_STORAGE=1 needs the local Supabase API URL and a service role key. Run db:local:start with Docker running, or set PRISM_LOCAL_SUPABASE_SERVICE_ROLE_KEY.');
  if (storage && command === 'start') await ensureStorageBucket(storage);
  const mailpit = mailRequested ? `http://127.0.0.1:${project.smtpPort}` : undefined;
  if (mailpit && command === 'start') await startMailpit({ name: `prism-mailpit-${project.id}`, port: project.smtpPort });
  const env = developmentEnv(databaseUrl, project, appPorts, readFileSync(secretFile, 'utf8').trim(), { storage, mailpit, integrations });
  const hostEnvFile = join(localRoot, 'api.env');
  writeEnv(hostEnvFile, env);
  const dockerUrl = new URL(databaseUrl);
  dockerUrl.hostname = 'host.docker.internal';
  const dockerStorage = storage && { ...storage, url: storage.url.replace(/\/\/(?:127\.0\.0\.1|localhost)/, '//host.docker.internal') };
  writeEnv(join(localRoot, 'docker.env'), developmentEnv(dockerUrl.href, project, appPorts, env.PRISM_SESSION_SECRET, { storage: dockerStorage, mailpit: mailpit?.replace('127.0.0.1', 'host.docker.internal'), integrations }));
  const studioUrl = studioRequested ? `http://127.0.0.1:${project.studioPort}` : null;
  writeFileSync(join(localRoot, 'database.json'), JSON.stringify({ projectId: project.id, dbPort: project.dbPort, studioUrl, hostEnvFile }, null, 2));
  if (command === 'start') {
    const childEnv = { ...process.env, ...env, PRISM_ENV_FILE: hostEnvFile };
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: resolveDatabaseUrl(childEnv), ssl: false, connectionTimeoutMillis: 10000 });
    try { await pool.query('select 1'); } finally { await pool.end(); }
    const migrated = spawnSync(process.execPath, [join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], { cwd: join(root, 'apps/api'), env: childEnv, stdio: 'inherit' });
    if (migrated.error || migrated.status !== 0) throw new Error('Local migrations failed. Prism apps were not started.');
  }
  console.log(`Local Supabase ready: ${project.id}; database 127.0.0.1:${project.dbPort}; ${studioUrl ? `Studio ${studioUrl}` : 'Studio off (set PRISM_LOCAL_SUPABASE_STUDIO=1 to start it)'}`);
  if (mailpit) console.log(`Local test inbox: ${mailpit} (captured only; no external relay)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const command = process.argv[2] || 'start';
  if (!['start', 'status', 'stop', 'check'].includes(command)) throw new Error('Use start, status, stop or check.');
  runLocalSupabase(command).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
