import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismChatEventFacts, PrismChatReadModel, PrismChatSupplierRow } from '@prism/contexts/read-models';
import type { PrismChatInput, PrismChatModelOutput } from '@prism/types';
import type { AiToolHandler } from '../../../contracts/ai-governance/ai-gateway.port';
import type { AiSuggestionRecord, NewAiSuggestion } from '../../../contracts/ai-governance/ai-action-run-store.port';
import { AI_USE_CASE_REGISTRY } from '../gateway/ai-use-cases';
import { PrismChatQuota } from './prism-chat-quota';
import { PrismChatService } from './prism-chat.service';

const eventDay = new Date('2026-12-05T00:00:00.000Z');
const onTheDay = new Date('2026-12-05T07:30:00.000Z');
const weekBefore = new Date('2026-11-28T02:00:00.000Z');

const event: PrismChatEventFacts = {
  id: 'evt_1', eventName: 'Acme Year-End Gala', eventType: 'Corporate gala', eventDate: eventDay, phase: 'pre_planning', archived: false,
  guestCount: 200, proposalStatus: 'approved', floorPlanStatus: 'approved', coordinatorIds: ['coord_on_event'],
};
const supplier = (overrides: Partial<PrismChatSupplierRow>): PrismChatSupplierRow => ({
  id: 'req', supplierName: 'Supplier', category: 'Catering', status: 'selected', booked: true, awaitingQuote: false,
  eventDayStatus: 'not_started', ingressAt: null, quoteDueAt: null, ...overrides,
});
const suppliers = [
  supplier({ id: 'req_lights', supplierName: 'Bright Lights Co.', category: 'Lights', eventDayStatus: 'late', ingressAt: new Date('2026-12-05T06:00:00.000Z') }),
  supplier({ id: 'req_sound', supplierName: 'Loud Sound Inc.', category: 'Sound', eventDayStatus: 'arrived' }),
  supplier({ id: 'req_flowers', supplierName: 'Bloom Florals', category: 'Flowers', status: 'open', booked: false, awaitingQuote: true, quoteDueAt: new Date('2026-12-01T09:00:00.000Z') }),
];

function reads(): PrismChatReadModel {
  return {
    findEvent: vi.fn(async (id: string) => (id === event.id ? event : null)),
    findSuppliers: vi.fn(async () => suppliers),
    findOpenTasks: vi.fn(async () => [{ id: 'task_1', title: 'Call Ana at 0917 123 4567 about the stage', priority: 'high', assignedRole: 'Program Coordinator', dueAt: new Date('2026-12-05T07:00:00.000Z') }]),
    findOpenProblems: vi.fn(async () => []),
    findUnpaidPayments: vi.fn(async () => [{ id: 'pay_1', label: 'Balance', amount: 500_000, remainingBalance: 250_000, dueDate: new Date('2026-12-01T00:00:00.000Z') }]),
    findOpenCompliance: vi.fn(async () => []),
    findGuests: vi.fn(async () => ({ expected: 200, checkedIn: 80, lastHour: 30 })),
    findCounts: vi.fn(async () => ({ suppliersRequested: 3, suppliersBooked: 2, suppliersArrived: 1, tasksOpen: 1, tasksDone: 3, paymentsTotal: 500_000, paymentsReceived: 250_000 })),
  };
}

function memoryStore() {
  const rows = new Map<string, AiSuggestionRecord & { sourceKey: string }>();
  return {
    rows,
    createSuggestion: vi.fn(async (input: NewAiSuggestion) => {
      if ([...rows.values()].some((row) => row.sourceKey === input.sourceKey)) return null;
      const id = `aisug_${rows.size + 1}`;
      rows.set(id, { id, eventId: input.eventId, featureName: input.featureName, status: 'pending_human_approval', proposedActions: input.proposedActions, changeType: input.changeType, expiresAt: input.expiresAt, facts: input.facts, sourceKey: input.sourceKey });
      return id;
    }),
    findSuggestion: vi.fn(async (id: string) => rows.get(id) ?? null),
    findSuggestionBySource: vi.fn(async (sourceKey: string) => [...rows.values()].find((row) => row.sourceKey === sourceKey) ?? null),
  };
}

type Turn = { input: PrismChatInput; tools: string[]; results: Record<string, unknown> };

function chatWith(answer: (turn: Turn) => PrismChatModelOutput, actor: Record<string, unknown>, options: { paused?: boolean } = {}) {
  const turns: Turn[] = [];
  const gateway = {
    run: vi.fn(async (_useCase: string, input: PrismChatInput, call?: { tools?: readonly AiToolHandler[] }) => {
      const tools = call?.tools ?? [];
      const results: Record<string, unknown> = {};
      for (const tool of tools) results[tool.name] = JSON.parse(await tool.execute({}));
      const turn = { input, tools: tools.map((tool) => tool.name), results };
      turns.push(turn);
      return { outcome: 'completed', output: answer(turn) };
    }),
  };
  const access = { resolveActor: vi.fn(() => actor), requireActorRole: vi.fn(async () => undefined), recordForbiddenAccess: vi.fn(async () => undefined) };
  const store = memoryStore();
  const autonomy = { read: vi.fn(async () => ({ standardChanges: false, askFirst: new Set<string>(), pausedEventIds: new Set(options.paused ? [event.id] : []) })) };
  const service = new PrismChatService(gateway as never, access as never, reads(), store as never, autonomy as never, new PrismChatQuota());
  return { service, gateway, access, store, turns };
}

const pmcm = { id: 'user_joy', role: 'pmcm-admin', name: 'Joy' };
const coordinator = { id: 'user_ben', role: 'coordinator', coordinatorId: 'coord_on_event', name: 'Ben' };

function stringKeys(value: unknown, key = ''): string[] {
  if (typeof value === 'string') return [key];
  if (Array.isArray(value)) return value.flatMap((item) => stringKeys(item, key));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([child, item]) => stringKeys(item, child));
  return [];
}

describe('P.R.I.S.M chat', () => {
  it('answers PMCM from fact packs, shows names the model never saw, and turns a reminder into a suggestion that asks first', async () => {
    const { service, store, turns } = chatWith(() => ({
      blocks: [
        { kind: 'text', text: 'One supplier still owes a quote.' },
        { kind: 'records', title: 'Waiting for a quote', refs: ['s3', 's99'] },
        { kind: 'action', action: 'remind_supplier_to_quote', ref: 's3' },
        { kind: 'action', action: 'remind_supplier_to_quote', ref: 's2' },
        { kind: 'progress', measure: 'payments_received' },
        { kind: 'choices', options: ['Which payments are overdue?'] },
      ],
    }), pmcm);

    const answer = await service.ask('evt_1', { question: 'Who still owes us a quote?', history: [] }, {} as never, new Date('2026-11-29T02:00:00.000Z'));

    const [turn] = turns;
    expect(turn.tools).toEqual(['overview', 'suppliers', 'tasks', 'problems', 'guests', 'payments', 'compliance']);
    expect(JSON.stringify(turn.results)).not.toMatch(/Bright Lights|Bloom Florals|req_|0917/);
    expect(stringKeys(turn.input).filter((key) => !(AI_USE_CASE_REGISTRY['prism.chat'].freeTextKeys ?? []).includes(key))).toEqual([]);
    expect(turn.input).toMatchObject({ mode: 'planning', allowed: { actions: ['remind_supplier_to_quote'] } });
    expect(answer.mode).toBe('planning');
    expect(answer.blocks).toEqual([
      { kind: 'text', text: 'One supplier still owes a quote.' },
      { kind: 'records', title: 'Waiting for a quote', pack: 'suppliers', rows: [{ id: 'req_flowers', title: 'Bloom Florals', detail: 'Flowers · waiting for their quote, due Dec 1', flagged: false }] },
      { kind: 'action', suggestion: expect.objectContaining({ label: 'Remind Bloom Florals about their quote', pending: true, steps: [{ step: 0, label: 'Remind Bloom Florals to send their Flowers quote' }] }) },
      { kind: 'progress', label: 'Payments received', done: 250_000, total: 500_000, unit: 'peso' },
      { kind: 'choices', options: ['Which payments are overdue?'] },
    ]);
    expect(store.createSuggestion).toHaveBeenCalledTimes(1);
    expect(store.createSuggestion.mock.calls[0][0]).toMatchObject({ sourceKey: 'small-job:quote-reminder:req_flowers', changeType: 'normal', requestedBy: 'Joy' });
  });

  it('lets a coordinator on the event ask only on the event day, about event-day facts, and reuses the late-supplier suggestion', async () => {
    const lateLights = () => ({ blocks: [
      { kind: 'alert' as const, tone: 'urgent' as const, text: 'The lights supplier is late.' },
      { kind: 'action' as const, action: 'handle_late_supplier' as const, ref: 's1' },
      { kind: 'action' as const, action: 'remind_supplier_to_quote' as const, ref: 's1' },
      { kind: 'progress' as const, measure: 'payments_received' as const },
    ] });

    const stranger = chatWith(lateLights, { ...coordinator, coordinatorId: 'coord_elsewhere' });
    await expect(stranger.service.ask('evt_1', { question: 'Who is late?' }, {} as never, onTheDay)).rejects.toBeInstanceOf(ForbiddenException);
    expect(stranger.access.recordForbiddenAccess).toHaveBeenCalled();

    const early = chatWith(lateLights, coordinator);
    const tooEarly = await early.service.ask('evt_1', { question: 'Who is late?' }, {} as never, weekBefore);
    expect(tooEarly.blocks).toEqual([{ kind: 'limit', text: expect.stringContaining('12 hours') }]);
    expect(early.gateway.run).not.toHaveBeenCalled();

    const onsite = chatWith(lateLights, coordinator);
    const first = await onsite.service.ask('evt_1', { question: 'Who is late?' }, {} as never, onTheDay);
    const again = await onsite.service.ask('evt_1', { question: 'Who is late now?' }, {} as never, new Date(onTheDay.getTime() + 60_000));

    expect(onsite.turns[0].tools).toEqual(['overview', 'suppliers', 'tasks', 'problems', 'guests']);
    expect(onsite.turns[0].results.overview).not.toHaveProperty('payments');
    expect(onsite.turns[0].results.suppliers).toMatchObject({ suppliers: [{ ref: 's1', category: 'Lights', late: true, dueAt: '14:00' }, { ref: 's2', arrival: 'arrived' }] });
    expect(first.mode).toBe('onsite');
    expect(first.blocks).toEqual([
      { kind: 'alert', tone: 'urgent', text: 'The lights supplier is late.' },
      { kind: 'action', suggestion: expect.objectContaining({ label: "Bright Lights Co. hasn't arrived", pending: true, steps: [
        { step: 0, label: "Log an urgent problem: Bright Lights Co. hasn't arrived" },
        { step: 1, label: 'Add a task to call Bright Lights Co. now' },
      ] }) },
    ]);
    expect(onsite.store.rows.size).toBe(1);
    expect([...onsite.store.rows.values()][0]).toMatchObject({ sourceKey: 'event-day:late-supplier:req_lights', featureName: 'P.R.I.S.M event day', changeType: 'emergency' });
    expect(again.blocks[1]).toEqual(first.blocks[1]);
  });

  it('suggests nothing while P.R.I.S.M is paused for the event', async () => {
    const { service, store } = chatWith(() => ({ blocks: [{ kind: 'action', action: 'remind_supplier_to_quote', ref: 's3' }] }), pmcm, { paused: true });

    const answer = await service.ask('evt_1', { question: 'Remind the florist' }, {} as never, new Date('2026-11-29T02:00:00.000Z'));

    expect(answer.blocks).toEqual([{ kind: 'text', text: "P.R.I.S.M couldn't find that in this event's records." }]);
    expect(store.createSuggestion).not.toHaveBeenCalled();
  });

  it('answers one question at a time and at most thirty an hour per person', async () => {
    let release: () => void = () => undefined;
    const { service, gateway } = chatWith(() => ({ blocks: [{ kind: 'text', text: 'Fine.' }] }), pmcm);
    gateway.run.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ outcome: 'completed', output: { blocks: [{ kind: 'text', text: 'Slow.' }] } }); }));
    const at = new Date('2026-11-29T02:00:00.000Z');

    const slow = service.ask('evt_1', { question: 'First question' }, {} as never, at);
    await vi.waitFor(() => expect(gateway.run).toHaveBeenCalledTimes(1));
    await expect(service.ask('evt_1', { question: 'Second question' }, {} as never, at)).resolves.toMatchObject({ blocks: [{ kind: 'limit', text: 'P.R.I.S.M is still answering your last question.' }] });
    release();
    await expect(slow).resolves.toMatchObject({ questionsLeft: 29 });

    for (let asked = 1; asked < 30; asked += 1) await service.ask('evt_1', { question: `Question ${asked}` }, {} as never, at);
    const spent = await service.ask('evt_1', { question: 'One more' }, {} as never, at);
    expect(spent).toMatchObject({ questionsLeft: 0, blocks: [{ kind: 'limit', text: expect.stringContaining('ask again at 11:00 AM') }] });
    expect(gateway.run).toHaveBeenCalledTimes(30);
  });
});
