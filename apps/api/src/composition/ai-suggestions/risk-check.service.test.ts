import { describe, expect, it, vi } from 'vitest';
import { riskCheckFactsSchema } from '@prism/types';
import type { EventRiskFacts } from '@prism/contexts/read-models';
import { unreplacedWithdrawals } from '../../modules/read-models/application/services/ai-practices-read-models.service';
import { memoryStore } from './ai-suggestions.test-support';
import { RiskCheckService, suggestedRaise } from './risk-check.service';

const now = new Date('2026-12-05T02:00:00.000Z');

const facts = (overrides: Partial<EventRiskFacts> = {}): EventRiskFacts => ({
  eventId: 'evt_gala',
  eventName: 'Year-end Gala',
  eventDate: new Date('2026-12-12T10:00:00.000Z'),
  assessment: { level: 'medium', revision: 2 },
  openRiskSeverities: [],
  unreplacedWithdrawals: [],
  overduePayments: [],
  ...overrides,
});

describe('suggestedRaise', () => {
  it('raises to high for a withdrawal close to the event, listing only the reasons above the current level', () => {
    const action = suggestedRaise(facts({
      unreplacedWithdrawals: [{ supplierName: 'Hapag Kitchen', category: 'Catering' }],
      overduePayments: [{ label: 'Deposit', remaining: 50000, dueDate: new Date('2026-12-01T02:00:00.000Z') }],
    }), now);

    expect(action).toEqual({
      kind: 'raise_event_risk', eventId: 'evt_gala', level: 'high', fromLevel: 'medium', revision: 2,
      note: 'Hapag Kitchen withdrew from Catering and no replacement is booked.',
    });
  });

  it('weighs a withdrawal far from the event and a recent overdue payment as medium, and long overdue as high', () => {
    const far = facts({ eventDate: new Date('2027-02-01T10:00:00.000Z'), assessment: null, unreplacedWithdrawals: [{ supplierName: 'Lumina Lights', category: 'Lights' }] });
    expect(suggestedRaise(far, now)).toMatchObject({ level: 'medium', fromLevel: null, revision: 0 });

    const overdue = (dueDate: string) => facts({ assessment: null, overduePayments: [{ label: 'Deposit', remaining: 50000, dueDate: new Date(dueDate) }] });
    expect(suggestedRaise(overdue('2026-12-01T02:00:00.000Z'), now)).toMatchObject({ level: 'medium', note: 'Deposit (₱50,000) is 4 days overdue.' });
    expect(suggestedRaise(overdue('2026-11-10T02:00:00.000Z'), now)).toMatchObject({ level: 'high' });
  });

  it('follows open compliance risks, and never suggests keeping or lowering the level', () => {
    expect(suggestedRaise(facts({ openRiskSeverities: ['critical', 'high', 'critical'] }), now)).toMatchObject({ level: 'critical', note: '2 open critical risks in Rules & compliance.' });
    expect(suggestedRaise(facts({ assessment: { level: 'high', revision: 4 }, overduePayments: [{ label: 'Deposit', remaining: 1, dueDate: new Date('2026-12-04T02:00:00.000Z') }] }), now)).toBeNull();
    expect(suggestedRaise(facts({ assessment: null, openRiskSeverities: ['low'] }), now)).toBeNull();
  });
});

describe('unreplacedWithdrawals', () => {
  it('counts a withdrawal only while nobody is booked in its category', () => {
    const booking = (supplierName: string, categoryId: string, assignmentStatus: string) => ({ eventId: 'evt_gala', supplierName, category: categoryId, categoryId, assignmentStatus });

    expect(unreplacedWithdrawals([
      booking('Hapag Kitchen', 'catering', 'withdrawn'),
      booking('Lamesa Catering', 'catering', 'confirmed'),
      booking('Lumina Lights', 'lights', 'withdrawn'),
    ])).toEqual([{ supplierName: 'Lumina Lights', category: 'lights' }]);
  });
});

describe('RiskCheckService', () => {
  it('asks PMCM first, once per risk revision and level', async () => {
    const store = memoryStore();
    const reads = { findEventRiskFacts: vi.fn(async () => [facts({ unreplacedWithdrawals: [{ supplierName: 'Hapag Kitchen', category: 'Catering' }] })]) };
    const service = new RiskCheckService(store, reads as never);

    expect(await service.suggestRiskLevels(now)).toBe(1);
    expect(await service.suggestRiskLevels(now)).toBe(0);
    expect([...store.suggestions.values()][0]).toMatchObject({ status: 'pending_human_approval', changeType: 'normal', eventId: 'evt_gala', featureName: 'P.R.I.S.M risk check' });
    expect(riskCheckFactsSchema.parse([...store.suggestions.values()][0].facts)).toMatchObject({ level: 'high', reasons: ['Hapag Kitchen withdrew from Catering and no replacement is booked'] });
  });
});
