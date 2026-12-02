import assert from 'node:assert/strict';
import test from 'node:test';
import { loadDomainReferencePolicy, validateDomainReferencePolicy } from './check-domain-reference-policy.mjs';

function fixture() {
  return structuredClone(loadDomainReferencePolicy());
}

test('accepts the current scalar references', () => {
  assert.deepEqual(validateDomainReferencePolicy(fixture()), []);
});

test('rejects foreign-key profiles, because no foreign key may cross domains', () => {
  const source = fixture();
  source.policy.foreignKeyProfiles = [];
  assert.ok(validateDomainReferencePolicy(source).some((error) => error.startsWith('Cross-domain foreign keys are not allowed')));
});

test('rejects scalar references whose owner no longer matches Prisma ownership', () => {
  const source = fixture();
  source.policy.scalarReferences[0].sourceOwner = 'commercial';
  assert.ok(validateDomainReferencePolicy(source).includes('Source owner drift for scalar reference: FloorPlan.eventId'));
});

test('rejects scalar links to fields missing from the Prisma schema', () => {
  const source = fixture();
  source.policy.scalarReferences[0].source = 'FloorPlan.missingEventId';
  assert.ok(validateDomainReferencePolicy(source).includes('Unknown scalar source: FloorPlan.missingEventId'));
});