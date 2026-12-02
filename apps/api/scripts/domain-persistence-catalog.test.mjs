import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  domainPersistenceCatalog,
  loadOwnershipManifest,
  ownerTableReference,
  renderOwnerTableReferences,
} from './domain-persistence-catalog.mjs';

describe('domain persistence catalog', () => {
  it('selects every registered table in its owner schema and leaves retired tables out', () => {
    const manifest = loadOwnershipManifest();
    const catalog = domainPersistenceCatalog(manifest);

    assert.equal(catalog.tables.length, manifest.ownership.length);
    assert.equal(catalog.schemas.length, 8);
    for (const retired of manifest.retiredTables) {
      assert.equal(catalog.tables.some(({ table, schema }) => table === retired.table && schema === retired.schema), false, retired.table);
    }
    assert.equal(catalog.tables.find(({ table }) => table === 'quotes').schema, 'commercial');
    assert.equal(catalog.tables.find(({ table }) => table === 'privacy_legal_holds').schema, 'platform_ops');
  });

  it('resolves exact owner table tokens to the owner schema', () => {
    const manifest = loadOwnershipManifest();
    assert.equal(renderOwnerTableReferences('SELECT id FROM {{commercial.quotes}}', manifest), 'SELECT id FROM "commercial"."quotes"');
    assert.equal(ownerTableReference(manifest, 'commercial', 'quotes').model, 'OpsSupplierQuote');
  });

  it('fails closed for unmapped or duplicate owner table tokens', () => {
    assert.throws(
      () => renderOwnerTableReferences('SELECT * FROM {{commercial.unknown}}', { ownership: [] }),
      /map commercial\.unknown exactly once/,
    );
    assert.throws(
      () => ownerTableReference({
        ownership: [
          { domain: 'commercial', table: 'quotes', schema: 'commercial' },
          { domain: 'commercial', table: 'quotes', schema: 'commercial' },
        ],
      }, 'commercial', 'quotes'),
      /map commercial\.quotes exactly once/,
    );
  });

  it('rejects duplicate schema/table ownership instead of silently dropping a row', () => {
    const manifest = {
      ownership: [
        { model: 'First', schema: 'commercial', table: 'quotes', domain: 'commercial' },
        { model: 'Second', schema: 'commercial', table: 'quotes', domain: 'commercial' },
      ],
    };

    assert.throws(() => domainPersistenceCatalog(manifest), /assigns commercial\.quotes more than once/);
  });

  it('rejects missing ownership rows', () => {
    assert.throws(() => domainPersistenceCatalog({ ownership: [] }), /must contain ownership rows/);
  });

  it('registers each event-games table under its dedicated owner schema', () => {
    const catalog = domainPersistenceCatalog(loadOwnershipManifest());
    const games = catalog.tables.filter(({ domain }) => domain === 'event-games');

    assert.equal(games.length, 13);
    assert.ok(games.every(({ schema }) => schema === 'event_games'));
  });
});
