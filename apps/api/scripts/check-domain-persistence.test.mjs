import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, unlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  loadPrivateWriteSources,
  validateDomainPersistence,
  validatePrivateWrites,
  validateWritePolicy,
} from './check-domain-persistence.mjs';

const ownership = [
  { model: 'OpsSupplierQuoteRequest', schema: 'commercial', table: 'quote_requests', domain: 'commercial' },
  { model: 'OpsSupplierQuote', schema: 'commercial', table: 'quotes', domain: 'commercial' },
  { model: 'OpsEvent', schema: 'event_lifecycle', table: 'events', domain: 'event-lifecycle' },
];

const foreignKeys = [
  {
    schema: 'commercial',
    table: 'quotes',
    name: 'quotes_request_id_fkey',
    definition: 'FOREIGN KEY (request_id) REFERENCES commercial.quote_requests(id) ON DELETE RESTRICT',
    columns: ['request_id'],
    domain: 'commercial',
  },
];

const ownershipManifest = {
  summary: {
    totalTables: ownership.length,
    schemas: 2,
    sameDomainFks: 1,
    domains: [
      { domain: 'commercial', schema: 'commercial' },
      { domain: 'event-lifecycle', schema: 'event_lifecycle' },
    ],
  },
  ownership,
  foreignKeys,
};

const schemaText = `
model OpsSupplierQuoteRequest {
  id String @id
  quotes OpsSupplierQuote[]
  @@map("quote_requests")
  @@schema("commercial")
}

model OpsSupplierQuote {
  id String @id
  requestId String @map("request_id")
  eventId String @map("event_id")
  request OpsSupplierQuoteRequest @relation(fields: [requestId], references: [id])
  @@map("quotes")
  @@schema("commercial")
}

model OpsEvent {
  id String @id
  @@map("events")
  @@schema("event_lifecycle")
}
`;

const crossDomainSchemaText = schemaText
  .replace('  request OpsSupplierQuoteRequest @relation(fields: [requestId], references: [id])\n',
    '  request OpsSupplierQuoteRequest @relation(fields: [requestId], references: [id])\n  event OpsEvent @relation(fields: [eventId], references: [id])\n');

describe('domain persistence ownership', () => {
  it('accepts a schema whose relations are the classified same-domain foreign keys', () => {
    const result = validateDomainPersistence({ ownershipManifest, schemaText });

    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.summary, { models: 3, foreignKeys: 1, crossDomainForeignKeys: 0 });
  });

  it('rejects a cross-domain Prisma relation', () => {
    const result = validateDomainPersistence({ ownershipManifest, schemaText: crossDomainSchemaText });

    assert.match(result.errors.join('\n'), /cross-domain Prisma relation OpsSupplierQuote\.event/);
    assert.equal(result.summary.crossDomainForeignKeys, 1);
  });

  it('rejects a manifest foreign key that crosses domains', () => {
    const crossing = { schema: 'commercial', table: 'quotes', name: 'quotes_event_id_fkey', domain: 'commercial',
      definition: 'FOREIGN KEY (event_id) REFERENCES event_lifecycle.events(id) ON DELETE CASCADE', columns: ['event_id'] };
    const result = validateDomainPersistence({
      ownershipManifest: { ...ownershipManifest, summary: { ...ownershipManifest.summary, sameDomainFks: 2 }, foreignKeys: [...foreignKeys, crossing] },
      schemaText: crossDomainSchemaText,
    });

    assert.match(result.errors.join('\n'), /foreign key quotes_event_id_fkey crosses domains \(commercial -> event-lifecycle\)/);
  });

  it('rejects a Prisma relation omitted from the ownership register', () => {
    const result = validateDomainPersistence({
      ownershipManifest: { ...ownershipManifest, summary: { ...ownershipManifest.summary, sameDomainFks: 0 }, foreignKeys: [] },
      schemaText,
    });

    assert.match(result.errors.join('\n'), /Prisma relation is not classified in the ownership manifest: commercial\.quotes\(request_id\)/);
  });

  it('rejects Prisma models that have no owner and owner rows without a model', () => {
    const result = validateDomainPersistence({
      ownershipManifest,
      schemaText: `${schemaText}\nmodel UnownedRecord {\n  id String @id\n  @@map("mystery_records")\n  @@schema("mystery")\n}\n`,
    });

    assert.match(result.errors.join('\n'), /Prisma model UnownedRecord maps to unowned table mystery\.mystery_records/);
  });

  it('requires each owner to resolve to one unique schema', () => {
    const invalidManifest = {
      ...ownershipManifest,
      summary: {
        ...ownershipManifest.summary,
        domains: [
          { domain: 'commercial', schema: 'commercial' },
          { domain: 'event-lifecycle', schema: 'commercial' },
        ],
      },
      ownership: ownership.map((entry) => entry.domain === 'event-lifecycle' ? { ...entry, schema: 'commercial' } : entry),
    };
    const result = validateDomainPersistence({ ownershipManifest: invalidManifest, schemaText });

    assert.match(result.errors.join('\n'), /schema commercial is assigned to multiple domains/);
  });

  it('requires each manifest table to have exactly one Prisma model', () => {
    const missingModelSchema = schemaText.replace(/model OpsSupplierQuoteRequest \{[\s\S]*?\n\}\n/, '');
    const result = validateDomainPersistence({ ownershipManifest, schemaText: missingModelSchema });

    assert.match(result.errors.join('\n'), /ownership manifest table commercial\.quote_requests has no Prisma model/);
  });

  it('allows an owning context to mutate its own Prisma model', () => {
    const findings = validatePrivateWrites({
      ownershipManifest,
      schemaText,
      sourceFiles: {
        'apps/api/src/modules/commercial/application/quotes.service.ts':
          'await this.prisma.opsSupplierQuote.update({ data: { requestId } });',
      },
    });

    assert.deepEqual(findings, []);
  });

  it('rejects a direct Prisma mutation from a non-owning context', () => {
    const findings = validatePrivateWrites({
      ownershipManifest,
      schemaText,
      sourceFiles: {
        'apps/api/src/modules/platform-ops/application/trust/service.ts':
          'await this.prisma.opsSupplierQuote.update({ data: { requestId } });',
      },
    });

    assert.equal(findings.length, 1);
    assert.equal(findings[0].kind, 'Prisma write');
    assert.equal(findings[0].sourceDomain, 'platform-ops');
    assert.equal(findings[0].targetDomain, 'commercial');
  });

  it('rejects nested cross-domain relation writes but permits same-domain relations', () => {
    const findings = validatePrivateWrites({
      ownershipManifest,
      schemaText: crossDomainSchemaText,
      sourceFiles: {
        'apps/api/src/modules/commercial/application/quotes.service.ts': [
          'await this.prisma.opsSupplierQuote.update({ data: { request: { connect: { id: requestId } } } });',
          'await this.prisma.opsSupplierQuote.update({ data: { event: { connect: { id: eventId } } } });',
        ].join('\n'),
      },
    });

    assert.equal(findings.length, 1);
    assert.equal(findings[0].kind, 'nested Prisma relation write');
    assert.equal(findings[0].model, 'OpsEvent');
    assert.equal(findings[0].sourceDomain, 'commercial');
    assert.equal(findings[0].targetDomain, 'event-lifecycle');
  });

  it('excludes fixture and test sources from production private-write scans', () => {
    const findings = validatePrivateWrites({
      ownershipManifest,
      schemaText,
      sourceFiles: {
        'apps/api/src/fixtures/sample-seed.ts':
          'await this.prisma.opsEvent.update({ data: { name } });',
        'apps/api/src/modules/commercial/application/quotes.service.test.ts':
          'await this.prisma.opsEvent.update({ data: { name } });',
      },
    });

    assert.deepEqual(findings, []);
  });

  it('classifies mutating raw SQL against the owning table and fails closed on dynamic SQL', () => {
    const findings = validatePrivateWrites({
      ownershipManifest,
      schemaText,
      sourceFiles: {
        'apps/api/src/modules/commercial/application/quotes.service.ts': [
          'await this.prisma.$executeRaw`INSERT INTO "event_lifecycle"."events" ("id") VALUES (${id}) ON CONFLICT ("id") DO UPDATE SET "id" = EXCLUDED."id"`;',
          'await this.prisma.$queryRaw`WITH eligible AS MATERIALIZED (SELECT "id" FROM "event_lifecycle"."events" FOR UPDATE OF "events") INSERT INTO "event_lifecycle"."events" ("id") SELECT "id" FROM eligible ON CONFLICT ("id") DO UPDATE SET "id" = EXCLUDED."id"`;',
          'await this.prisma.$queryRaw`SELECT "id" FROM "event_lifecycle"."events" FOR UPDATE`;',
          'await this.prisma.$executeRawUnsafe(sql);',
        ].join('\n'),
        'apps/api/src/modules/event-lifecycle/application/events.service.ts':
          'await this.prisma.$queryRaw`WITH eligible AS MATERIALIZED (SELECT "id" FROM "event_lifecycle"."events" FOR UPDATE OF "events") INSERT INTO "event_lifecycle"."events" ("id") SELECT "id" FROM eligible ON CONFLICT ("id") DO UPDATE SET "id" = EXCLUDED."id"`;',
      },
    });

    assert.equal(findings.length, 3);
    assert.ok(
      findings.some(({ targetDomain, model }) => targetDomain === 'event-lifecycle' && model === 'event_lifecycle.events'),
      JSON.stringify(findings),
    );
    assert.ok(findings.some(({ detail }) => detail?.includes('dynamic')));
  });

  it('requires a supported policy version and no transitional write exceptions', () => {
    assert.deepEqual(validateWritePolicy({ policyVersion: 1, transitionalWrites: [] }), []);
    assert.match(validateWritePolicy({ policyVersion: 2, transitionalWrites: [] }).join('\n'), /supported policyVersion 1/);
    assert.match(validateWritePolicy({ policyVersion: 1, transitionalWrites: [{}] }).join('\n'), /allows no transitional write exceptions/);
  });

});

it('checks new untracked source files and ignores tracked files removed from the working tree', () => {
  const root = mkdtempSync(join(tmpdir(), 'prism-write-scan-'));
  try {
    execFileSync('git', ['init', '--quiet', root]);
    const modules = join(root, 'apps/api/src/modules');
    mkdirSync(modules, { recursive: true });
    writeFileSync(join(modules, 'removed.ts'), 'export const removed = true;');
    execFileSync('git', ['add', '.'], { cwd: root });
    unlinkSync(join(modules, 'removed.ts'));
    writeFileSync(join(modules, 'added.ts'), 'export const added = true;');
    assert.deepEqual(loadPrivateWriteSources(root), { 'apps/api/src/modules/added.ts': 'export const added = true;' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});
