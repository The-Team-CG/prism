import { describe, expect, it, vi } from 'vitest';
import { supplierProblemFactsSchema } from '@prism/types';
import type { RepeatSupplierProblem } from '@prism/contexts/read-models';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { openSupplierIncidents, type SupplierNoteRow } from '../../modules/read-models/application/services/ai-practices-read-models.service';
import { AiSuggestionService } from './ai-suggestion.service';
import { memoryStore } from './ai-suggestions.test-support';
import { RepeatProblemsService } from './repeat-problems.service';

const now = new Date('2026-12-05T02:00:00.000Z');
const pmcm = { id: 'usr_joy', name: 'Joy', role: 'pmcm-admin', email: 'joy@example.test' } as ResolvedEventOpsActor;

const problem: RepeatSupplierProblem = {
  supplierId: 'sup_hapag',
  supplierName: 'Hapag Kitchen',
  category: 'Catering',
  count: 3,
  latestNoteId: 'note_3',
  incidents: [
    { kind: 'no_show', eventName: 'Year-end Gala', at: '2026-11-28T10:00:00.000Z' },
    { kind: 'late', eventName: 'Product Launch', at: '2026-11-10T01:00:00.000Z' },
    { kind: 'contract_mismatch', eventName: 'Team Summit', at: '2026-10-02T03:00:00.000Z' },
  ],
};

function setup(problems: RepeatSupplierProblem[] = [problem]) {
  const store = memoryStore();
  const reads = { findRepeatSupplierProblems: vi.fn(async () => problems) };
  const steps = { run: vi.fn(async () => null) };
  const access = { requireActorRole: vi.fn(async () => undefined) };
  const suggestions = new AiSuggestionService(store, {} as never, { write: vi.fn() } as never, access as never, steps as never, {} as never);
  return { service: new RepeatProblemsService(store, reads as never), store, steps, suggestions, reads };
}

const note = (id: string, key: string | null, at: string): SupplierNoteRow => ({ id, supplierId: 'sup_hapag', eventId: 'evt_1', idempotencyKey: key, createdAt: new Date(at) });

describe('RepeatProblemsService', () => {
  it('asks PMCM first, with the problems spelled out, and suggests once per latest problem', async () => {
    const { service, store, reads } = setup();

    expect(await service.suggestSupplierProblems(now)).toBe(1);
    expect(await service.suggestSupplierProblems(now)).toBe(0);
    expect(reads.findRepeatSupplierProblems).toHaveBeenCalledWith(expect.objectContaining({ threshold: 3, since: new Date('2026-09-06T02:00:00.000Z') }));
    const [suggestion] = store.suggestions.values();
    expect(suggestion).toMatchObject({ status: 'pending_human_approval', changeType: 'normal', eventId: null });
    expect(suggestion.proposedActions[0]).toMatchObject({
      kind: 'record_supplier_problem',
      supplierId: 'sup_hapag',
      problemKey: 'note_3',
      summary: "Hapag Kitchen (Catering) had 3 problems in 90 days. Didn't show up at Year-end Gala (Nov 28); Late at Product Launch (Nov 10); Didn't match the contract at Team Summit (Oct 2).",
    });
    expect(supplierProblemFactsSchema.parse(suggestion.facts)).toMatchObject({ supplierName: 'Hapag Kitchen', category: 'Catering', incidents: problem.incidents });
  });

  it('looks past suppliers it already asked about, so a turned-down one never blocks the next', async () => {
    const others = Array.from({ length: 25 }, (_, index) => ({ ...problem, supplierId: `sup_${index}`, latestNoteId: `note_${index}` }));
    const { service, store } = setup(others);
    expect(await service.suggestSupplierProblems(now)).toBe(20);

    expect(await service.suggestSupplierProblems(now)).toBe(5);
    expect(store.suggestions.size).toBe(25);
  });

  it('notes the problem on the supplier only after PMCM says yes', async () => {
    const { service, store, steps, suggestions } = setup();
    await service.suggestSupplierProblems(now);
    const [id] = store.suggestions.keys();

    expect(steps.run).not.toHaveBeenCalled();
    await suggestions.approve(id, {}, pmcm);

    expect(steps.run).toHaveBeenCalledWith(expect.objectContaining({ kind: 'record_supplier_problem', supplierId: 'sup_hapag' }), pmcm);
  });
});

describe('openSupplierIncidents', () => {
  it('counts a late booking that became a no-show once, and only problems since the last review', () => {
    const incidents = openSupplierIncidents([
      note('note_old', 'supplier-withdraw-note:qr_0', '2026-09-20T00:00:00.000Z'),
      note('note_review', 'supplier-problem-note:sup_hapag:note_old', '2026-10-01T00:00:00.000Z'),
      note('note_late', 'supplier-ingress-late-note:qr_1', '2026-11-28T09:00:00.000Z'),
      note('note_noshow', 'supplier-no-show-note:qr_1', '2026-11-28T10:00:00.000Z'),
      note('note_manual', null, '2026-11-02T00:00:00.000Z'),
    ]);

    expect(incidents.map((incident) => incident.id)).toEqual(['note_noshow', 'note_manual']);
  });
});
