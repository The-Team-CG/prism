import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { AuthSecurityService } from '../src/modules/identity-access/application/auth/auth-security.service.ts';
import { seedProfile } from './seed-data.mjs';
import { showcaseStorage } from '../src/fixtures/showcase/showcase-storage.mjs';
import { accountRows } from '../src/fixtures/seed-accounts.mjs';
import { inspectMigrationHistory } from './db-migration-history.mjs';
import { normalizeDatabaseConnection } from './db-connection-config.mjs';
import { conformeDocumentSchema } from '@prism/types';

const accountRowsToInsert = accountRows.filter(row => row.table !== 'commercial.supplier_categories');

const connectionString = process.env.PRISM_SEED_TEST_URL;
test('migrated PostgreSQL: prerequisites, atomic failure, reruns, edits, collisions, and fixture access links', { skip: !connectionString }, async t => {
  const connection = normalizeDatabaseConnection(connectionString, { env: { DB_SSL: 'false' } });
  const url = new URL(connection.connectionString);
  assert.ok(connection.isLoopback, 'Integration tests require loopback PostgreSQL.');
  const name = `prism_seed_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new Pool({ connectionString, max: 1 });
  await admin.query(`CREATE DATABASE "${name}"`);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.href, max: 1 });
  try {
    const migration = spawnSync(process.execPath, [fileURLToPath(new URL('../../../node_modules/prisma/build/index.js', import.meta.url)), 'migrate', 'deploy'], {
      cwd: new URL('../', import.meta.url), windowsHide: true, encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: url.href, DIRECT_URL: url.href, PRISM_ENV_FILE: '__no_implicit_environment__' },
    });
    assert.equal(migration.status, 0, 'Disposable database migration deploy must succeed.');
    const client = await pool.connect();
    try {
      const anchor = '2027-03-12T00:00:00+08:00';
      const run = options => seedProfile(client, { anchor, ...options });
      const count = async table => Number((await client.query(`SELECT count(*) FROM ${table}`)).rows[0].count);
      await t.test('missing prerequisites and read-only previews do not insert', async () => {
        await assert.rejects(run({ profile: 'portal-uat' }), /prerequisites/);
        const preview = await run({ profile: 'accounts', mode: 'dry-run' });
        assert.equal(preview.missing.length, accountRowsToInsert.length);
        assert.equal(preview.existing, accountRows.length - accountRowsToInsert.length);
        assert.equal(await count('identity_access.users'), 0);
      });
      await t.test('a late constraint failure rolls back every earlier account insert', async () => {
        await client.query("CREATE FUNCTION public.reject_test_coordinator() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$");
        await client.query('CREATE TRIGGER seed_test_failure BEFORE INSERT ON operations.coordinators FOR EACH ROW EXECUTE FUNCTION public.reject_test_coordinator()');
        await assert.rejects(run({ profile: 'accounts', passwordFor: () => AuthSecurityService.hashPassword('test-only-password') }), /test failure/);
        assert.equal(await count('identity_access.users'), 0);
        assert.equal(await count('commercial.suppliers'), 0);
        await client.query('DROP TRIGGER seed_test_failure ON operations.coordinators');
        await client.query('DROP FUNCTION public.reject_test_coordinator()');
      });
      await t.test('accounts authenticate with the API password implementation and reruns preserve password/2FA', async () => {
        assert.equal((await run({ profile: 'accounts', passwordFor: () => AuthSecurityService.hashPassword('test-only-password') })).inserted, accountRowsToInsert.length);
        const users = (await client.query('SELECT * FROM identity_access.users')).rows;
        assert.equal(users.length, 6);
        for (const user of users) assert.equal(await AuthSecurityService.verifyPassword(user.password, 'test-only-password'), true);
        await client.query("UPDATE identity_access.users SET two_factor_secret='tester-2fa', failed_login_count=2 WHERE id='usr_pmcm'");
        assert.equal((await run({ profile: 'accounts' })).inserted, 0);
        assert.equal((await client.query("SELECT two_factor_secret FROM identity_access.users WHERE id='usr_pmcm'")).rows[0].two_factor_secret, 'tester-2fa');
      });
      await t.test('all scenario rows insert and a rerun preserves tester edits', async () => {
        assert.equal((await run({ profile: 'portal-uat', mode: 'dry-run' })).missing.length, 175);
        assert.equal((await run({ profile: 'portal-uat' })).inserted, 175);
        await client.query("UPDATE live_ops.event_day_tasks SET notes='tester changed this', status='done' WHERE id='task_uat_live_registration'");
        assert.equal((await run({ profile: 'portal-uat' })).inserted, 0);
        assert.equal((await run({ profile: 'portal-uat', mode: 'verify' })).missing.length, 0);
        const task = (await client.query("SELECT notes,status FROM live_ops.event_day_tasks WHERE id='task_uat_live_registration'")).rows[0];
        assert.deepEqual(task, { notes: 'tester changed this', status: 'done' });
        assert.equal(await count('event_lifecycle.events'), 6);
      });
      await t.test('Manila schedule and account/event access links match the chosen scenario', async () => {
        const date = (await client.query("SELECT to_char(event_date, 'YYYY-MM-DD HH24:MI') AS local FROM event_lifecycle.events WHERE id='evt_uat_live_261024'")).rows[0].local;
        assert.equal(date, '2027-03-12 00:00');
        const links = await client.query("SELECT a.id FROM operations.coordinator_assignments a JOIN operations.coordinators c ON c.id=a.coordinator_id JOIN identity_access.users u ON u.id=c.user_id WHERE u.id='usr_coord' AND a.event_id='evt_uat_live_261024'");
        assert.equal(links.rowCount, 1);
        const roles = (await client.query('SELECT role FROM operations.coordinator_assignments')).rows;
        for (const { role } of roles) assert.ok(['General Coordinator', 'Registration Staff'].includes(role));
        assert.equal((await inspectMigrationHistory(client)).issues.length, 0);
      });
      await t.test('wrong owner links are rejected without changing tester data', async () => {
        await client.query("UPDATE commercial.quote_requests SET supplier_id='sup_bloom' WHERE id='rq_uat_xperto_submit'");
        await assert.rejects(run({ profile: 'portal-uat' }), /identity collision/);
        assert.equal((await client.query("SELECT supplier_id FROM commercial.quote_requests WHERE id='rq_uat_xperto_submit'")).rows[0].supplier_id, 'sup_bloom');
      });
      await t.test('showcase creates its accounts once and a rerun rebuilds its records from the catalog only', async () => {
        const otherEvents = await count('event_lifecycle.events');
        const storageRoot = mkdtempSync(join(tmpdir(), 'prism-showcase-files-'));
        const storage = showcaseStorage({ PRISM_STORAGE_PROVIDER: 'local', PRISM_STORAGE_LOCAL_DIRECTORY: storageRoot });
        const showcase = (options) => run({ profile: 'showcase', scenarioDate: '2027-03-12', storage, ...options });
        const first = await showcase({ passwordFor: () => AuthSecurityService.hashPassword('test-only-password') });
        const appFile = 'events/shw_evt_himap_year_end/objects/client_document/app_upload.pdf';
        mkdirSync(join(storageRoot, 'events/shw_evt_himap_year_end/objects/client_document'), { recursive: true });
        writeFileSync(join(storageRoot, appFile), '%PDF-1.4');
        await client.query(`INSERT INTO platform_ops.stored_objects (id, event_id, owner_record_type, owner_record_id, usage, logical_target, original_file_name, content_type, declared_byte_size, checksum_sha256, uploader_actor_id, uploader_actor_role, lifecycle_state, provider_object_key)
          VALUES ('app_upload', 'shw_evt_himap_year_end', 'event', 'shw_evt_himap_year_end', 'client_document', 'client-upload:x', 'seating.pdf', 'application/pdf', 8, repeat('a', 64), 'u', 'client', 'stored', $1)`, [appFile]);
        assert.equal(first.created.filter((label) => label.startsWith('identity_access.users/')).length, 4);
        await client.query("UPDATE identity_access.users SET two_factor_secret='tester-2fa' WHERE email='antoneeeeetorres@gmail.com'");
        await client.query("UPDATE live_ops.event_day_tasks SET status='done' WHERE id='shw_ons_late_task_2'");
        await client.query("INSERT INTO operations.check_ins (id, event_id, guest_name) VALUES ('app_checkin', 'shw_evt_ons_registration', 'Walk-in')");
        await client.query("INSERT INTO commercial.payment_refunds (id, receipt_id, amount, refunded_date, method, reference_number, reason, recorded_by) SELECT 'app_refund', id, 1000, now(), 'Bank Transfer', 'REF-1', 'Overpaid', 'PMCM' FROM commercial.payment_receipts WHERE id='shw_pst_archived_receipt_balance'");
        await client.query("INSERT INTO commercial.supplier_categories (id, slug, name) VALUES ('shw_cat_lights', 'lights-and-sound', 'Lights and Sound')");
        await client.query("UPDATE commercial.suppliers SET category_id = 'shw_cat_lights' WHERE id = 'shw_sup_luzon'");
        const again = await showcase({});
        assert.equal(await count("commercial.supplier_categories WHERE id LIKE 'shw\\_%'"), 0, 'showcase files suppliers under PMCM categories and drops the ones an older seed added');
        assert.equal((await client.query("SELECT c.slug FROM commercial.suppliers s JOIN commercial.supplier_categories c ON c.id = s.category_id WHERE s.id = 'shw_sup_luzon'")).rows[0].slug, 'production');
        assert.deepEqual(again.created, []);
        assert.equal(again.inserted, first.inserted);
        assert.equal((await showcase({ mode: 'verify' })).missing.length, 0);
        assert.equal(again.removedFiles, 1);
        assert.equal(existsSync(join(storageRoot, appFile)), false);
        const seededKeys = (await client.query("SELECT provider_object_key FROM platform_ops.stored_objects WHERE event_id LIKE 'shw\\_%'")).rows.map((row) => row.provider_object_key);
        assert.equal(seededKeys.length, again.stored);
        assert.ok(seededKeys.every((key) => readFileSync(join(storageRoot, key)).subarray(0, 5).toString() === '%PDF-'));
        rmSync(storageRoot, { recursive: true, force: true });
        assert.equal((await client.query("SELECT status FROM live_ops.event_day_tasks WHERE id='shw_ons_late_task_2'")).rows[0].status, 'blocked');
        assert.equal(await count("operations.check_ins WHERE id='app_checkin'"), 0);
        assert.equal(await count("commercial.payment_refunds WHERE id='app_refund'"), 0);
        const pmcm = (await client.query("SELECT password, two_factor_secret, two_factor_optional FROM identity_access.users WHERE email='antoneeeeetorres@gmail.com'")).rows[0];
        assert.equal(pmcm.two_factor_secret, 'tester-2fa');
        assert.equal(pmcm.two_factor_optional, true, 'the seeded PMCM admin can sign in without an authenticator');
        assert.equal(await AuthSecurityService.verifyPassword(pmcm.password, 'test-only-password'), true);
        assert.equal(await count("event_lifecycle.events WHERE id NOT LIKE 'shw\_%'"), otherEvents, 'other fixtures are untouched');
        const signed = (await client.query(`SELECT x.document, e.contract_total, s.total_amount FROM event_lifecycle.conforme_executions x
          JOIN event_lifecycle.events e ON e.id = x.event_id JOIN commercial.billing_statements s ON s.event_id = e.id WHERE x.status = 'completed' AND e.id LIKE 'shw\_%'`)).rows;
        assert.equal(signed.length, 6, 'pre-planning, onsite and post-event events have signed conformes');
        for (const item of signed) {
          assert.equal(conformeDocumentSchema.parse(item.document).total, item.contract_total);
          assert.equal(item.total_amount, item.contract_total);
        }
      });
    } finally { client.release(); }
  } finally {
    await pool.end();
    await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    await admin.end();
  }
});
