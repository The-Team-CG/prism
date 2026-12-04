import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AiAutonomySettings } from '@prism/contexts/platform-ops';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { AiAutonomyService } from './ai-autonomy.service';
import { AiSuggestionService } from './ai-suggestion.service';
import { memoryStore } from './ai-suggestions.test-support';
import { SmallJobsService } from './small-jobs.service';

const now = new Date('2026-12-05T02:00:00.000Z');
const quote = (requestId: string, eventId = 'evt_1') => ({ requestId, eventId, supplierName: 'Hapag Kitchen', category: 'Catering', dueDate: new Date('2026-12-05T09:00:00.000Z') });

function setup(settings: Partial<AiAutonomySettings> = {}, quotes = [quote('qr_1')]) {
  const store = memoryStore();
  const settingsStore = {
    read: vi.fn(async (): Promise<AiAutonomySettings> => ({ standardChanges: false, askFirst: new Set(), pausedEventIds: new Set(), ...settings })),
    setStandardChanges: vi.fn(), setAskFirst: vi.fn(), setEventPaused: vi.fn(),
  };
  const reads = { findQuotesAwaitingReply: vi.fn(async () => quotes), findQuoteRequestSupplierEmail: vi.fn() };
  const steps = { run: vi.fn(async () => null) };
  const suggestions = new AiSuggestionService(store, {} as never, { write: vi.fn() } as never, {} as never, steps as never, {} as never);
  const service = new SmallJobsService(store, settingsStore, reads as never, suggestions);
  return { service, store, steps, reads };
}

describe('SmallJobsService', () => {
  it('asks first while the main switch is off, and sends nothing', async () => {
    const { service, store, steps } = setup();

    expect(await service.remindSuppliersAwaitingQuotes(now)).toEqual({ ranOnItsOwn: 0, askedFirst: 1 });
    expect([...store.suggestions.values()][0]).toMatchObject({ status: 'pending_human_approval', changeType: 'normal', proposedActions: [expect.objectContaining({ kind: 'remind_supplier_to_quote', requestId: 'qr_1' })] });
    expect(steps.run).not.toHaveBeenCalled();
  });

  it('sends the reminder on its own once the switch is on, once per quote request', async () => {
    const { service, store, steps } = setup({ standardChanges: true });

    expect(await service.remindSuppliersAwaitingQuotes(now)).toEqual({ ranOnItsOwn: 1, askedFirst: 0 });
    expect(await service.remindSuppliersAwaitingQuotes(now)).toEqual({ ranOnItsOwn: 0, askedFirst: 0 });
    expect(steps.run).toHaveBeenCalledTimes(1);
    expect(steps.run).toHaveBeenCalledWith(expect.objectContaining({ kind: 'remind_supplier_to_quote' }), expect.objectContaining({ name: 'P.R.I.S.M' }));
    expect([...store.suggestions.values()][0]).toMatchObject({ status: 'approved', decidedBy: 'P.R.I.S.M', changeType: 'standard' });
  });

  it('asks first when PMCM chose "Ask me first" for this job, and skips paused events', async () => {
    const askFirst = setup({ standardChanges: true, askFirst: new Set(['remind_supplier_to_quote']) });
    expect(await askFirst.service.remindSuppliersAwaitingQuotes(now)).toEqual({ ranOnItsOwn: 0, askedFirst: 1 });

    const paused = setup({ standardChanges: true, pausedEventIds: new Set(['evt_1']) });
    expect(await paused.service.remindSuppliersAwaitingQuotes(now)).toEqual({ ranOnItsOwn: 0, askedFirst: 0 });
    expect(paused.store.suggestions.size).toBe(0);
  });

  it('stops doing it on its own at the daily limit and asks first instead', async () => {
    const quotes = Array.from({ length: 32 }, (_, index) => quote(`qr_${index}`));
    const { service } = setup({ standardChanges: true }, quotes);

    expect(await service.remindSuppliersAwaitingQuotes(now)).toEqual({ ranOnItsOwn: 30, askedFirst: 2 });
  });
});

describe('AiAutonomyService', () => {
  const admin = { id: 'usr_1', role: 'pmcm-admin', name: 'Maxine', explicit: true, verified: true } as ResolvedEventOpsActor;
  const coordinator = { ...admin, role: 'coordinator', name: 'Joy' } as ResolvedEventOpsActor;

  function autonomy() {
    const settings = {
      read: vi.fn(async (): Promise<AiAutonomySettings> => ({ standardChanges: true, askFirst: new Set(), pausedEventIds: new Set(['evt_1']) })),
      setStandardChanges: vi.fn(), setAskFirst: vi.fn(), setEventPaused: vi.fn(),
    };
    const access = { requireActorRole: vi.fn(async (actor: ResolvedEventOpsActor, roles: string[]) => { if (!roles.includes(actor.role)) throw new ForbiddenException('No'); }) };
    const runs = { countRunsSince: vi.fn(async (kind: string, actor: string) => (kind === 'remind_supplier_to_quote' && actor === 'P.R.I.S.M' ? 12 : 0)) };
    return { service: new AiAutonomyService(settings, access as never, runs as never), settings, runs };
  }

  it('lists every job with who decides, and lets only PMCM admins change anything', async () => {
    const { service, settings, runs } = autonomy();

    const view = await service.read(admin, new Date('2026-12-05T02:00:00.000Z'));
    expect(view.jobs).toContainEqual(expect.objectContaining({ kind: 'remind_supplier_to_quote', changeType: 'standard', askFirst: false, dailyCap: 30, doneOnItsOwn: 12 }));
    expect(view.jobs).toContainEqual(expect.objectContaining({ kind: 'request_supplier_quote', changeType: 'normal', askFirst: true, doneOnItsOwn: null }));
    expect(runs.countRunsSince).toHaveBeenCalledWith('remind_supplier_to_quote', 'P.R.I.S.M', new Date('2026-12-04T02:00:00.000Z'));
    expect(view.pausedEventIds).toEqual(['evt_1']);

    await expect(service.update({ standardChanges: false }, coordinator)).rejects.toBeInstanceOf(ForbiddenException);
    expect(settings.setStandardChanges).not.toHaveBeenCalled();
  });

  it('only offers "Ask me first" for jobs P.R.I.S.M may do on its own', async () => {
    const { service, settings } = autonomy();

    await service.update({ askFirst: { kind: 'remind_supplier_to_quote', value: true } }, admin);
    expect(settings.setAskFirst).toHaveBeenCalledWith('remind_supplier_to_quote', true, 'Maxine');
    await expect(service.update({ askFirst: { kind: 'request_supplier_quote', value: false } }, admin)).rejects.toThrow('Only jobs P.R.I.S.M does on its own');
  });
});
