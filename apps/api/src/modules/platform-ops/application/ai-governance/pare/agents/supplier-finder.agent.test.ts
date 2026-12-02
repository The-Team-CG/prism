import { describe, expect, it } from 'vitest';
import type { PareSupplierCandidateSource } from '@prism/contexts/read-models';
import { SupplierFinderAgent } from './supplier-finder.agent';

function supplier(id: string, name: string, overrides: Partial<PareSupplierCandidateSource> = {}): PareSupplierCandidateSource {
  return {
    id,
    name,
    tier: 'Tier 1',
    serviceInclusions: '',
    performanceNotes: '',
    reviewRatings: [],
    confirmedOnEvent: false,
    eventQuoteAmount: null,
    ...overrides,
  };
}

describe('SupplierFinderAgent', () => {
  it('lists every supplier not already booked on the event, including two that share a name', async () => {
    const candidates = await new SupplierFinderAgent().findPareSupplierCandidates([
      supplier('sup_north', 'Lumina Lights'),
      supplier('sup_south', 'Lumina Lights'),
      supplier('sup_booked', 'Sonic Audio', { confirmedOnEvent: true }),
    ]);

    expect(candidates.map((candidate) => candidate.supplierId)).toEqual(['sup_north', 'sup_south']);
  });
});
