#!/usr/bin/env node
/**
 * Runs `prisma generate` only when the generated client is out of date. That saves about 7 seconds on each
 * start-prism run in which the schema did not change.
 *
 * The stamp records a hash of the schema and the Prisma versions, plus the generated client's package name,
 * which Prisma derives from the schema it generated. A reinstall that wipes or replaces the client changes
 * that name, so the client is regenerated then too.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return undefined; } };

export function generatorInputs(repoRoot) {
  const hash = createHash('sha256');
  hash.update(readFileSync(join(repoRoot, 'apps/api/prisma/schema.prisma')));
  for (const name of ['prisma', '@prisma/client']) hash.update(`\0${name}@${readJson(join(repoRoot, 'node_modules', name, 'package.json'))?.version}`);
  return hash.digest('hex');
}

export function generatedClientId(repoRoot) {
  return readJson(join(repoRoot, 'node_modules/.prisma/client/package.json'))?.name ?? null;
}

export function isClientCurrent(stamp, inputs, clientId) {
  return Boolean(clientId) && stamp?.inputs === inputs && stamp?.client === clientId;
}

function main() {
  const stampPath = join(root, '.local-dev/prisma-generate.json');
  const inputs = generatorInputs(root);
  if (isClientCurrent(readJson(stampPath), inputs, generatedClientId(root))) {
    console.log('Prisma client is current; skipped prisma generate.');
    return;
  }
  console.log('Generating Prisma client');
  const prismaCli = join(root, 'node_modules/prisma/build/index.js');
  if (!existsSync(prismaCli)) throw new Error('Install dependencies with npm install first.');
  const result = spawnSync(process.execPath, [prismaCli, 'generate'], { cwd: join(root, 'apps/api'), stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    process.exitCode = result.status || 1;
    return;
  }
  mkdirSync(dirname(stampPath), { recursive: true });
  writeFileSync(stampPath, JSON.stringify({ inputs, client: generatedClientId(root) }, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
