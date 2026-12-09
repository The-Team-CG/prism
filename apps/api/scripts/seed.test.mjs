import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSeedOptions } from './seed.mjs';
import { assertSeedTarget, describeSeedTarget, loadSeedEnvironment, scenarioAnchor } from './seed-target.mjs';
import { compareMigrationHistory, migrationChecksums } from './db-migration-history.mjs';
import { SUPPLIER_PROBLEM_THRESHOLD } from '@prism/types';

test('migration doctor reports proven historical fixtures separately and rejects edited or unrelated SQL', () => {
  const name = '20261021104500_event-lifecycle_uat_portal_data';
  const sql = readFileSync(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url));
  const applied = [{ migration_name: name, checksum: 'b2007aec777f5189d66486d3dd3437dbdf902da49a536387c74ac825237803c2', finished_at: new Date(), rolled_back_at: null }];
  const report = compareMigrationHistory(new Map([[name, migrationChecksums(sql)]]), applied);
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.historicalVariants, [name]);
  assert.deepEqual(report.lineEndingOnly, []);
  const edited = compareMigrationHistory(new Map([[name, migrationChecksums(`${sql}\n-- edited`)]]), applied);
  assert.equal(edited.issues[0].issue, 'checksum-mismatch');
  const unrelated = compareMigrationHistory(new Map([['unrelated', migrationChecksums(sql)]]), [{ ...applied[0], migration_name: 'unrelated' }]);
  assert.equal(unrelated.issues[0].issue, 'checksum-mismatch');
});

test('target checks reject production, remote local labels, transaction poolers, and a different project on a shared pooler', () => {
  const base = { DATABASE_URL: 'postgresql://postgres.project_a:secret@aws-0-test.pooler.supabase.com:5432/postgres', PRISM_SEED_ENV: 'uat' };
  const target = describeSeedTarget(base);
  const pinned = { ...base, PRISM_SEED_TARGET: target.fingerprint };
  assert.doesNotThrow(() => assertSeedTarget(pinned, target));
  assert.throws(() => assertSeedTarget({ ...pinned, NODE_ENV: 'production' }, target), /production/);
  assert.throws(() => assertSeedTarget({ ...pinned, PRISM_SEED_ENV: 'local' }, target), /loopback/);
  const differentProject = describeSeedTarget({ ...base, DATABASE_URL: base.DATABASE_URL.replace('project_a', 'project_b') });
  assert.throws(() => assertSeedTarget(pinned, differentProject), /mismatch/);
  const transaction = describeSeedTarget({ ...base, DATABASE_URL: base.DATABASE_URL.replace(':5432', ':6543') });
  assert.throws(() => assertSeedTarget(pinned, transaction), /session pooler/);
});

test('only the explicit env file selects the seed database, even with stale process URLs', () => {
  const directory = mkdtempSync(join(tmpdir(), 'prism-seed-env-'));
  const file = join(directory, 'selected.env');
  const previous = process.env.DATABASE_URL;
  try {
    process.env.DATABASE_URL = 'postgresql://remote:stale@db.example.com/stale';
    writeFileSync(file, 'DATABASE_URL=postgresql://postgres:local@127.0.0.1:5432/test\nPRISM_SEED_ENV=local\n');
    const selected = loadSeedEnvironment(file);
    assert.equal(selected.DIRECT_URL, undefined);
    assert.equal(describeSeedTarget(selected).database.isLoopback, true);
    assert.throws(() => loadSeedEnvironment(), /Supply --env-file/);
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    rmSync(file); rmdirSync(directory);
  }
});

test('scenario dates use Manila midnight and reject malformed or impossible dates', () => {
  assert.equal(scenarioAnchor('2028-02-29'), '2028-02-29T00:00:00+08:00');
  for (const date of [undefined, '2026-02-29', '2026-13-01', '10/24/2026']) assert.throws(() => scenarioAnchor(date));
  assert.throws(() => parseSeedOptions(['--profile', 'accounts', '--verify', '--dry-run']), /Choose/);
  assert.throws(() => parseSeedOptions(['--profile', 'unknown']), /Choose/);
});

test('migration comparison distinguishes mismatch, pending, failed, missing-file, and rolled-back retries', () => {
  const done = (migration_name, checksum) => ({ migration_name, checksum, finished_at: 'done' });
  const report = compareMigrationHistory(new Map([['a', 'abc'], ['b', 'def'], ['c', 'ghi']]), [
    { migration_name: 'a', rolled_back_at: 'rolled back' }, done('a', 'abc'), done('b', 'wrong'),
    { migration_name: 'c' }, done('removed', 'xyz'),
  ]);
  assert.deepEqual(report.issues, [
    { migration: 'c', issue: 'unfinished' }, { migration: 'b', issue: 'checksum-mismatch' },
    { migration: 'c', issue: 'pending' }, { migration: 'removed', issue: 'missing-local-file' },
  ]);
});

test('Windows/Linux newline variants are reported separately from changed migration SQL', () => {
  const applied = [{ migration_name: 'migration', checksum: migrationChecksums('SELECT 1;\n')[0], finished_at: 'done' }];
  const local = new Map([['migration', migrationChecksums('SELECT 1;\r\n')]]);
  assert.deepEqual(compareMigrationHistory(local, applied).issues, []);
  assert.deepEqual(compareMigrationHistory(local, applied).lineEndingOnly, ['migration']);
  assert.equal(compareMigrationHistory(new Map([['migration', migrationChecksums('SELECT 2;\n')]]), applied).issues[0].issue, 'checksum-mismatch');
});

test('history profile: five deterministic years covering every lifecycle stage, with unique keys and the CLI profile', async () => {
  const { historyEvents, historyRows, historyStage, HISTORY_WINDOW } = await import('../src/fixtures/history-rows.mjs');
  const events = historyEvents();
  const span = Math.max(...events.map((event) => event.days)) - Math.min(...events.map((event) => event.days));
  assert.ok(span >= 365 * (HISTORY_WINDOW.monthsBack + HISTORY_WINDOW.monthsAhead) / 12 - 40, 'covers about five years');
  const stages = new Set(events.map((event) => event.stage));
  for (const stage of ['archived', 'closure', 'live', 'planning', 'briefing', 'inquiry', 'declined']) assert.ok(stages.has(stage), `has ${stage} events`);
  assert.equal(events.filter((event) => event.days === 0).length, 2, 'two live events today');
  assert.ok(events.some((event) => event.days === 0 && event.client.email === 'ana@ayala.test'), 'the client fixture account has a live event');
  assert.deepEqual([historyStage(-46), historyStage(-1), historyStage(0), historyStage(75), historyStage(200), historyStage(201)], ['archived', 'closure', 'live', 'planning', 'briefing', 'inquiry']);
  const keys = historyRows.map((row) => `${row.table}/${row.select.split(',')[0]}`);
  assert.equal(new Set(keys).size, keys.length, 'every seeded key is unique');
  assert.ok(historyRows.every((row) => row.identity.every((column) => row.columns.includes(column))), 'identity columns are always seeded');
  assert.ok(historyRows.every((row) => !/\bNULL\b/.test(row.select)), 'no untyped NULL reaches the seed SELECT');
  const again = await import(`../src/fixtures/history-rows.mjs?again=${Date.now()}`);
  assert.deepEqual(again.historyRows.map((row) => row.select), historyRows.map((row) => row.select), 'the same rows every run');
  assert.equal(parseSeedOptions(['--profile', 'history', '--scenario-date', '2026-11-11']).profile, 'history');
});

test('showcase profile: two events in each lifecycle stage, deterministic showcase-only ids, and the CLI profile', async () => {
  const { buildShowcaseRows, insertStatement, showcaseEventStages, SHOWCASE_ID_PREFIX } = await import('../src/fixtures/showcase/showcase-rows.mjs');
  const stages = {};
  for (const { stage } of showcaseEventStages()) stages[stage] = (stages[stage] ?? 0) + 1;
  assert.deepEqual(stages, { inquiry: 2, briefing_proposal: 2, conforme: 2, planning: 2, event_day: 2, closure_archive: 2 });
  const ids = { users: { pmcm: 'u_p', coordinator: 'u_c', supplier: 'u_s', client: 'u_cl' }, categories: {}, suppliers: {}, coordinators: {} };
  const people = Object.fromEntries(['pmcm', 'coordinator', 'supplier', 'client'].map((key) => [key, { name: key, email: `${key}@example.test` }]));
  const { rows, files } = await buildShowcaseRows({ scenarioDate: '2026-12-01', ids, people, providerName: 'local-filesystem-development' });
  const keys = rows.map((row) => `${row.table}/${row.id}`);
  assert.equal(new Set(keys).size, keys.length, 'every seeded key is unique');
  assert.ok(rows.every((row) => String(row.id).startsWith(SHOWCASE_ID_PREFIX)), 'every row id is a showcase id');
  assert.deepEqual((await buildShowcaseRows({ scenarioDate: '2026-12-01', ids, people, providerName: 'local-filesystem-development' })).rows.map((row) => `${row.table}/${row.id}`), keys, 'the same records every run');
  assert.equal(parseSeedOptions(['--profile', 'showcase', '--scenario-date', '2026-12-01']).profile, 'showcase');

  const value = (row, column) => row.values[row.columns.indexOf(column)];
  const jsonValue = (row, column) => JSON.parse(value(row, column).replace(/^'|'::jsonb$/g, '').replaceAll("''", "'"));
  const text = (row, column) => value(row, column)?.replace(/^'|'$/g, '');
  const { validateFloorplanScene, layoutChecks } = await import('@prism/floorplan-scene');
  for (const plan of rows.filter((row) => row.table === 'floorplan.floor_plans')) {
    const scene = jsonValue(plan, 'scene');
    assert.equal(validateFloorplanScene(scene).ok, true, `${plan.id} is a valid scene`);
    assert.deepEqual(layoutChecks(scene), [], `${plan.id} passes the layout checks`);
  }
  const plans = new Map(rows.filter((row) => row.table === 'floorplan.floor_plans').map((row) => [row.id, row]));
  const templates = rows.filter((row) => row.table === 'floorplan.venue_templates');
  assert.equal(templates.length, 6, 'six venue room templates');
  for (const template of templates) {
    const types = Object.values(jsonValue(plans.get(text(template, 'floor_plan_id')), 'scene').nodes).map((node) => node.type);
    assert.ok(types.includes('door') && types.includes('window'), `${text(template, 'name')} has doors and glass`);
    assert.equal(text(template, 'owner_id'), 'u_p');
  }
  const { createPlanningTemplateSchema } = await import('@prism/types');
  const planning = rows.filter((row) => row.table === 'event_lifecycle.planning_templates');
  assert.equal(planning.length, 5, 'five planning templates');
  for (const template of planning) {
    const version = rows.find((row) => row.table === 'event_lifecycle.planning_template_versions' && text(row, 'template_id') === template.id);
    const parsed = createPlanningTemplateSchema.safeParse({ name: text(template, 'name'), description: text(template, 'description'), items: jsonValue(version, 'items') });
    assert.ok(parsed.success, `${template.id} is a template PMCM could have saved: ${parsed.error?.issues.map((issue) => issue.message).join('; ')}`);
  }
  for (const template of [...templates, ...planning]) assert.match(insertStatement(template), /ON CONFLICT DO NOTHING$/, `${template.id} is created once and kept across refreshes`);
  const byKey = new Map(files.map((file) => [file.key, file]));
  const objects = rows.filter((row) => row.table === 'platform_ops.stored_objects');
  assert.equal(objects.length, files.length);
  for (const object of objects) {
    const file = byKey.get(text(object, 'provider_object_key'));
    assert.ok(file && Buffer.from(file.bytes).subarray(0, 5).toString() === '%PDF-', `${object.id} has its PDF`);
    assert.equal(Number(value(object, 'declared_byte_size')), file.bytes.byteLength);
    assert.equal(text(object, 'checksum_sha256'), createHash('sha256').update(file.bytes).digest('hex'));
  }
  assert.ok(rows.filter((row) => row.table === 'commercial.billing_statements').every((row) => text(row, 'storage_state') === 'stored'), 'every statement has its PDF');

  const problems = rows.filter((row) => row.table === 'commercial.supplier_reliability_notes');
  const bySupplier = Object.groupBy(problems, (row) => text(row, 'supplier_id'));
  assert.ok(Object.values(bySupplier).some((notes) => notes.length >= SUPPLIER_PROBLEM_THRESHOLD), 'one supplier has enough recent problems for P.R.I.S.M to flag');
  assert.ok(problems.every((row) => /^supplier-(ingress-late|contract-mismatch)-note:/.test(text(row, 'idempotency_key'))), 'problems use the keys the app writes');
  const openChanges = rows.filter((row) => row.table === 'event_lifecycle.scope_change_requests' && text(row, 'status') === 'submitted' && text(row, 'requested_by_role') === 'client');
  assert.equal(openChanges.length, 1, 'one client change request waits for PMCM, so P.R.I.S.M drafts its likely impact');
  const unanswered = rows.filter((row) => row.table === 'commercial.quote_requests' && text(row, 'status') === 'open');
  assert.ok(unanswered.length > 0 && unanswered.every((row) => value(row, 'due_date').includes('now() +')), 'unanswered quote requests fall due within a day, so P.R.I.S.M offers a reminder');
  const quotes = rows.filter((row) => row.table === 'commercial.quotes');
  for (const selected of quotes.filter((row) => text(row, 'status') === 'selected')) {
    const rivals = quotes.filter((row) => text(row, 'event_id') === text(selected, 'event_id') && text(row, 'category') === text(selected, 'category'));
    assert.ok(rivals.length >= 2, `${selected.id} was chosen over at least one other bid`);
    assert.equal(new Set(rivals.map((row) => text(row, 'amount'))).size, rivals.length, `${selected.id} competes on price`);
  }
});
