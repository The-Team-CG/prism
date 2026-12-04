import { describe, expect, it, vi } from 'vitest';
import { changeImpactFactsSchema } from '@prism/types';
import type { ChangeRequestAwaitingReview } from '@prism/contexts/read-models';
import { memoryStore } from './ai-suggestions.test-support';
import { ChangeImpactService, changeImpactNote } from './change-impact.service';

const request = (overrides: Partial<ChangeRequestAwaitingReview> = {}): ChangeRequestAwaitingReview => ({
  requestId: 'scope_1',
  eventId: 'evt_gala',
  title: '50 more guests',
  category: 'guest_count',
  frozen: false,
  bookedSuppliers: [{ supplierName: 'Hapag Kitchen', category: 'Catering' }, { supplierName: 'Lamesa Rentals', category: 'Furniture' }],
  unpaidPayments: [{ label: 'Final balance', remaining: 120000, dueDate: new Date('2026-12-10T02:00:00.000Z') }],
  ...overrides,
});

describe('changeImpactNote', () => {
  it('drafts the likely impact with the booked suppliers, unpaid payments, addendum and freeze', () => {
    expect(changeImpactNote(request({ frozen: true }))).toBe(
      'This kind of change usually affects billing, suppliers and the floor plan. Booked suppliers to check: Hapag Kitchen (Catering), Lamesa Rentals (Furniture). '
      + 'Unpaid: Final balance ₱120,000 due Dec 10. If the price changes, it will need an addendum. The event is frozen, so approving it needs a freeze exception.',
    );
  });

  it('leaves out what the change category does not touch, and says so when it cannot tell', () => {
    expect(changeImpactNote(request({ category: 'program' }))).toBe('This kind of change usually affects suppliers and coordinators. Booked suppliers to check: Hapag Kitchen (Catering), Lamesa Rentals (Furniture).');
    expect(changeImpactNote(request({ category: 'other' }))).toBe("P.R.I.S.M can't tell what this change affects; please judge it.");
  });
});

describe('ChangeImpactService', () => {
  it('asks PMCM first, once per change request, with the likely impact as the step', async () => {
    const store = memoryStore();
    const service = new ChangeImpactService(store, { findChangeRequestsAwaitingReview: vi.fn(async () => [request()]) } as never);

    expect(await service.suggestChangeReviews(new Date('2026-12-05T02:00:00.000Z'))).toBe(1);
    expect(await service.suggestChangeReviews(new Date('2026-12-05T03:00:00.000Z'))).toBe(0);
    expect([...store.suggestions.values()][0]).toMatchObject({
      status: 'pending_human_approval', changeType: 'normal', eventId: 'evt_gala',
      proposedActions: [{ kind: 'start_change_review', requestId: 'scope_1', impacts: { billing: true, supplier: true, coordinator: false, floorplan: true } }],
    });
    expect(changeImpactFactsSchema.parse([...store.suggestions.values()][0].facts)).toMatchObject({
      suppliers: [{ name: 'Hapag Kitchen', category: 'Catering' }, { name: 'Lamesa Rentals', category: 'Furniture' }],
      unpaid: [{ label: 'Final balance', remaining: 120000, dueAt: '2026-12-10T02:00:00.000Z' }],
      frozen: false,
    });
  });
});
