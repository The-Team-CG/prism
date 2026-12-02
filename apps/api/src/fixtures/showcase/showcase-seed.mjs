import { SHOWCASE_ACCOUNTS, SHOWCASE_CATEGORIES, SHOWCASE_COORDINATORS, SHOWCASE_SUPPLIERS } from './showcase-catalog.mjs';
import { SHOWCASE_ID_PREFIX, buildShowcaseRows, insertStatement } from './showcase-rows.mjs';

/**
 * Runs the `showcase` profile inside the caller's transaction. Apply refreshes it: every showcase record (and anything
 * the app has since attached to a showcase event) is deleted and the catalog is inserted again, so the data always
 * matches the catalog. Accounts, suppliers, categories and coordinators are matched by email or slug and reused when
 * the environment already has them; missing ones are created once and never changed on later runs.
 */

const LIKE_PREFIX = `${SHOWCASE_ID_PREFIX.replace('_', '\\_')}%`;
/** The audit log is hash-chained: removing entries would break verification, so they outlive refreshes. */
const KEPT_TABLES = new Set(['platform_ops.audit_logs']);
const textLiteral = (value) => `'${String(value).replaceAll("'", "''")}'`;
const textArray = (values) => `ARRAY[${values.map(textLiteral).join(', ')}]::text[]`;

export async function runShowcase(client, { scenarioDate, anchor, mode, passwordFor, storage }) {
  const apply = mode === 'apply';
  const directory = await resolveDirectory(client, { apply, passwordFor });
  if (!apply && directory.missing.length) {
    return { profile: 'showcase', mode, missing: directory.missing, note: 'Accounts or directory records are missing; apply creates them.' };
  }
  const { rows, files } = await buildShowcaseRows({ scenarioDate, ids: directory.ids, people: directory.people, providerName: storage.providerName });
  if (mode === 'verify') return { profile: 'showcase', mode, expected: rows.length, missing: await missingRows(client, rows) };
  const removal = await refreshPlan(client, new Set(rows.map((item) => item.table)));
  if (!apply) return { profile: 'showcase', mode, existingEvents: removal.eventIds.length, wouldInsert: rows.length, wouldStore: files.length, missing: [] };
  // Files first: a failed upload leaves the database untouched. Keys are fixed, so a rerun overwrites its own files;
  // files the app stored on showcase events since are returned for removal once the refresh commits.
  const previousKeys = (await client.query('SELECT provider_object_key FROM platform_ops.stored_objects WHERE event_id = ANY($1) AND provider_object_key IS NOT NULL', [removal.eventIds])).rows.map((item) => item.provider_object_key);
  for (const file of files) await storage.put(file.key, file.bytes, file.contentType);
  const seededKeys = new Set(files.map((file) => file.key));
  const deleted = await removeShowcase(client, removal);
  for (const item of rows) {
    try {
      await client.query(insertStatement(item).replaceAll('$1', textLiteral(anchor)));
    } catch (error) {
      // Name the record without its values: PostgreSQL messages can carry row data.
      throw new Error(`Showcase insert failed at ${item.table}/${item.id} (${error.code ?? 'error'}: ${error.message.split('\n')[0]}). No records were changed.`);
    }
  }
  return { profile: 'showcase', mode, created: directory.created, deleted, inserted: rows.length, stored: files.length, staleFiles: previousKeys.filter((key) => !seededKeys.has(key)), missing: [] };
}

/** After the refresh commits: remove the files of records the refresh deleted, so storage holds only live files. */
export async function removeStaleShowcaseFiles(storage, result) {
  const { staleFiles = [], ...report } = result;
  if (staleFiles.length) await storage.remove(staleFiles);
  return { ...report, ...(result.mode === 'apply' ? { removedFiles: staleFiles.length } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------
// Directory: accounts, categories, suppliers and coordinators, matched by their natural keys.

async function resolveDirectory(client, { apply, passwordFor }) {
  const ids = { users: {}, categories: {}, suppliers: {}, coordinators: {} };
  const people = {};
  const missing = [];
  const created = [];
  const create = async (label, statement, params) => {
    missing.push(label);
    if (!apply) return;
    await client.query(statement, params);
    created.push(label);
  };

  for (const [key, account] of Object.entries(SHOWCASE_ACCOUNTS)) {
    const found = (await client.query('SELECT id, name, email, role FROM identity_access.users WHERE email = $1', [account.email])).rows[0];
    if (found && found.role !== account.role) throw new Error(`${account.email} already exists as ${found.role}, not ${account.role}. Change the showcase catalog or that account first.`);
    const id = found?.id ?? `${SHOWCASE_ID_PREFIX}usr_${key}`;
    if (!found) {
      const password = apply ? await passwordFor(account.passwordKey) : '';
      await create(`identity_access.users/${account.email}`, `INSERT INTO identity_access.users (id, name, email, role, organization, password, approval_status)
        VALUES ($1, $2, $3, $4, $5, $6, 'approved')`, [id, account.name, account.email, account.role, account.organization, password]);
    }
    ids.users[key] = id;
    people[key] = { name: found?.name ?? account.name, email: account.email };
  }

  for (const category of SHOWCASE_CATEGORIES) {
    const found = (await client.query('SELECT id FROM commercial.supplier_categories WHERE slug = $1', [category.slug])).rows[0];
    ids.categories[category.key] = found?.id ?? `${SHOWCASE_ID_PREFIX}cat_${category.key}`;
    if (!found) await create(`commercial.supplier_categories/${category.slug}`, 'INSERT INTO commercial.supplier_categories (id, slug, name) VALUES ($1, $2, $3)', [ids.categories[category.key], category.slug, category.name]);
  }

  for (const supplier of SHOWCASE_SUPPLIERS) {
    const found = (await client.query('SELECT id FROM commercial.suppliers WHERE lower(email) = $1 ORDER BY created_at LIMIT 1', [supplier.email])).rows[0];
    ids.suppliers[supplier.key] = found?.id ?? `${SHOWCASE_ID_PREFIX}sup_${supplier.key}`;
    if (!found) await create(`commercial.suppliers/${supplier.email}`, `INSERT INTO commercial.suppliers (id, category_id, name, contact_name, email, phone, tier, service_inclusions)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [ids.suppliers[supplier.key], ids.categories[supplier.category], supplier.name, supplier.contact, supplier.email, supplier.phone, supplier.tier, supplier.inclusions]);
  }
  // Suppliers the showcase created joined PMCM's roster well before their first showcase quote.
  if (apply) await client.query("UPDATE commercial.suppliers SET created_at = now() - interval '18 months' WHERE id LIKE 'shw\\_sup\\_%' AND created_at > now() - interval '18 months'");

  for (const coordinator of SHOWCASE_COORDINATORS) {
    const userId = coordinator.account ? ids.users[coordinator.account] : null;
    const found = (await client.query('SELECT id, user_id FROM operations.coordinators WHERE lower(email) = $1 ORDER BY created_at LIMIT 1', [coordinator.email])).rows[0];
    ids.coordinators[coordinator.key] = found?.id ?? `${SHOWCASE_ID_PREFIX}coord_${coordinator.key}`;
    if (!found) {
      await create(`operations.coordinators/${coordinator.email}`, `INSERT INTO operations.coordinators (id, user_id, name, email, role_tags, skills_tags)
        VALUES ($1, $2, $3, $4, $5, $6)`, [ids.coordinators[coordinator.key], userId, coordinator.name, coordinator.email, coordinator.roleTags, coordinator.skills]);
    } else if (userId && !found.user_id) {
      // The coordinator portal finds a coordinator by its linked user; link the account to its existing record.
      await create(`operations.coordinators/${coordinator.email} (link account)`, 'UPDATE operations.coordinators SET user_id = $2 WHERE id = $1', [found.id, userId]);
    }
  }
  return { ids, people, missing, created };
}

// ---------------------------------------------------------------------------------------------------------------
// Refresh: delete every showcase record, and every record the app attached to a showcase event, children first.

async function refreshPlan(client, seededTables) {
  const eventIds = (await client.query('SELECT id FROM event_lifecycle.events WHERE id LIKE $1', [LIKE_PREFIX])).rows.map((item) => item.id);
  const inquiryIds = (await client.query('SELECT id FROM event_lifecycle.inquiries WHERE id LIKE $1', [LIKE_PREFIX])).rows.map((item) => item.id);
  const columns = (await client.query(`SELECT c.table_schema || '.' || c.table_name AS name, array_agg(c.column_name::text) AS columns
    FROM information_schema.columns c JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
    WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema') AND c.column_name IN ('id', 'event_id', 'inquiry_id')
    GROUP BY 1`)).rows;
  const tables = new Map(columns.filter((table) => !KEPT_TABLES.has(table.name)).map((table) => [table.name, new Set(table.columns)]));
  const foreignKeys = (await client.query(`SELECT k.conrelid::regclass::text AS child, k.confrelid::regclass::text AS parent, k.confdeltype AS rule,
      (SELECT array_agg(a.attname::text ORDER BY c.n) FROM unnest(k.conkey) WITH ORDINALITY c(attnum, n) JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = c.attnum) AS child_columns,
      (SELECT array_agg(a.attname::text ORDER BY c.n) FROM unnest(k.confkey) WITH ORDINALITY c(attnum, n) JOIN pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = c.attnum) AS parent_columns
    FROM pg_constraint k WHERE k.contype = 'f'`)).rows;
  return { eventIds, inquiryIds, tables, foreignKeys, seededTables };
}

/**
 * Which rows of a table belong to the showcase: rows of showcase events and inquiries, and the seed's own rows by id.
 * Directory records (accounts, suppliers, categories, coordinators) are not seeded rows, so they are never deleted.
 */
function predicate(table, columns, seededTables, events, inquiries) {
  if (table === 'event_lifecycle.events') return `id = ANY(${events})`;
  if (table === 'event_lifecycle.inquiries') return `id = ANY(${inquiries})`;
  const parts = [];
  if (columns.has('event_id')) parts.push(`event_id = ANY(${events})`);
  if (columns.has('inquiry_id')) parts.push(`inquiry_id = ANY(${inquiries})`);
  if (columns.has('id') && seededTables.has(table)) parts.push(`id LIKE '${LIKE_PREFIX}'`);
  return parts.length ? parts.join(' OR ') : null;
}

/** Tables in delete order: a table that references another goes before it. */
function deleteOrder(names, foreignKeys) {
  const pending = new Set(names);
  const edges = foreignKeys.filter((key) => pending.has(key.child) && pending.has(key.parent) && key.child !== key.parent);
  const order = [];
  while (pending.size) {
    const ready = [...pending].filter((name) => !edges.some((edge) => edge.parent === name && pending.has(edge.child)));
    // A reference cycle: delete the rest in any order and let the constraints decide.
    const next = ready.length ? ready : [...pending];
    for (const name of next.sort()) { order.push(name); pending.delete(name); }
  }
  return order;
}

async function removeShowcase(client, { eventIds, inquiryIds, tables, foreignKeys, seededTables }) {
  const scoped = [...tables].map(([name, columns]) => ({ name, where: predicate(name, columns, seededTables, textArray(eventIds), textArray(inquiryIds)) })).filter((table) => table.where);
  const scopedNames = new Set(scoped.map((table) => table.name));
  let deleted = 0;
  // Rows outside the showcase tables that block a delete (restrict/no action) go first; cascades clean up the rest.
  for (const key of foreignKeys.filter((item) => scopedNames.has(item.parent) && !scopedNames.has(item.child) && ['r', 'a'].includes(item.rule))) {
    const parent = scoped.find((table) => table.name === key.parent);
    const columns = (names) => `(${names.map((name) => `"${name}"`).join(', ')})`;
    const result = await client.query(`DELETE FROM ${key.child} WHERE ${columns(key.child_columns)} IN (SELECT ${columns(key.parent_columns)} FROM ${key.parent} WHERE ${parent.where})`);
    deleted += result.rowCount;
  }
  for (const name of deleteOrder(scoped.map((table) => table.name), foreignKeys)) {
    const table = scoped.find((item) => item.name === name);
    const result = await client.query(`DELETE FROM ${name} WHERE ${table.where}`).catch((error) => {
      throw new Error(`Showcase refresh could not delete from ${name} (${error.code ?? 'error'} ${error.constraint ?? ''}). No records were changed.`);
    });
    deleted += result.rowCount;
  }
  return deleted;
}

async function missingRows(client, rows) {
  const byTable = new Map();
  for (const item of rows) byTable.set(item.table, [...(byTable.get(item.table) ?? []), item]);
  const missing = [];
  for (const [table, items] of byTable) {
    const key = items[0].key;
    const found = new Set((await client.query(`SELECT "${key}"::text AS id FROM ${table} WHERE "${key}" = ANY($1)`, [items.map((item) => item.id)])).rows.map((item) => item.id));
    for (const item of items) if (!found.has(item.id)) missing.push(`${table}/${item.id}`);
  }
  return missing;
}
