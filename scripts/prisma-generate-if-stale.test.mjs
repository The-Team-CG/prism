import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generatedClientId, generatorInputs, isClientCurrent } from './prisma-generate-if-stale.mjs';

function fakeRepo({ schema = 'model A { id Int @id }', prisma = '7.10.1', client = '7.10.1', generated = 'prisma-client-abc' } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'prisma-stale-'));
  const write = (path, body) => { mkdirSync(join(repo, path, '..'), { recursive: true }); writeFileSync(join(repo, path), body); };
  write('apps/api/prisma/schema.prisma', schema);
  write('node_modules/prisma/package.json', JSON.stringify({ version: prisma }));
  write('node_modules/@prisma/client/package.json', JSON.stringify({ version: client }));
  if (generated) write('node_modules/.prisma/client/package.json', JSON.stringify({ name: generated }));
  return repo;
}

test('prisma generate is skipped only while the schema, Prisma versions and generated client all match the stamp', () => {
  const repo = fakeRepo();
  const stamp = { inputs: generatorInputs(repo), client: generatedClientId(repo) };
  assert.equal(isClientCurrent(stamp, generatorInputs(repo), generatedClientId(repo)), true);

  assert.equal(isClientCurrent(undefined, generatorInputs(repo), generatedClientId(repo)), false, 'first run has no stamp');
  for (const changed of [{ schema: 'model A { id Int @id\n name String }' }, { prisma: '7.11.0' }, { client: '7.11.0' }]) {
    const other = fakeRepo(changed);
    assert.equal(isClientCurrent(stamp, generatorInputs(other), generatedClientId(other)), false, JSON.stringify(changed));
  }
  const reinstalled = fakeRepo({ generated: 'prisma-client-default' });
  assert.equal(isClientCurrent(stamp, generatorInputs(reinstalled), generatedClientId(reinstalled)), false, 'a reinstall replaced the client');
  const wiped = fakeRepo({ generated: null });
  assert.equal(isClientCurrent(stamp, generatorInputs(wiped), generatedClientId(wiped)), false, 'the client is missing');
});
