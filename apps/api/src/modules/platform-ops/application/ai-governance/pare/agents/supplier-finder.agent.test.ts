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
    repeatProblemNotedAt: null,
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

  it('ranks a supplier with repeat problems on record last, even above its tier, and says why', async () => {
    const candidates = await new SupplierFinderAgent().findPareSupplierCandidates([
      supplier('sup_flagged', 'Hapag Kitchen', { tier: 'tier_1', reviewRatings: [5, 5], repeatProblemNotedAt: new Date('2026-11-20T00:00:00.000Z') }),
      supplier('sup_tier2', 'Lamesa Catering', { tier: 'tier_2', reviewRatings: [3] }),
    ]);

    expect(candidates.map((candidate) => candidate.supplierId)).toEqual(['sup_tier2', 'sup_flagged']);
    expect(candidates[1].reason).toContain('repeat problems on record');
    expect(candidates[0].reason).not.toContain('repeat problems');
  });
});
