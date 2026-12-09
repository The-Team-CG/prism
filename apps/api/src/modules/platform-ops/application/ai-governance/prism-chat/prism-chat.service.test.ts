import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismChatEventFacts, PrismChatReadModel, PrismChatSupplierRow } from '@prism/contexts/read-models';
import type { PrismChatInput } from '@prism/types';
import type { AiDraftEvent, AiToolHandler } from '../../../contracts/ai-governance/ai-gateway.port';
import type { AiSuggestionRecord, NewAiSuggestion } from '../../../contracts/ai-governance/ai-action-run-store.port';
import { AI_USE_CASE_REGISTRY } from '../gateway/ai-use-cases';
import { displayParts } from './prism-chat-program';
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
type GatewayCall = { tools?: readonly AiToolHandler[]; onDraft?: (event: AiDraftEvent) => void };

const program = (...lines: string[]) => lines.join('\n');

function chatWith(answer: (turn: Turn) => string, actor: Record<string, unknown>, options: { paused?: boolean } = {}) {
  const turns: Turn[] = [];
  const gateway = {
    run: vi.fn(async (_useCase: string, input: PrismChatInput, call?: GatewayCall) => {
      const tools = call?.tools ?? [];
      call?.onDraft?.({ type: 'start' });
      call?.onDraft?.({ type: 'text', text: 'Let me look that up.' });
      const results: Record<string, unknown> = {};
      for (const tool of tools) results[tool.name] = JSON.parse(await tool.execute({}));
      const turn = { input, tools: tools.map((tool) => tool.name), results };
      turns.push(turn);
      const output = { program: answer(turn) };
      if (call?.onDraft) {
        const text = JSON.stringify(output);
        call.onDraft({ type: 'start' });
        for (let offset = 0; offset < text.length; offset += 9) {
          call.onDraft({ type: 'text', text: text.slice(offset, offset + 9) });
          await new Promise((resolve) => setTimeout(resolve, 12));
        }
      }
      return { outcome: 'completed', output };
    }),
  };
  const access = { resolveActor: vi.fn(() => actor), requireActorRole: vi.fn(async () => undefined), recordForbiddenAccess: vi.fn(async () => undefined) };
  const store = memoryStore();
  const autonomy = { read: vi.fn(async () => ({ standardChanges: false, askFirst: new Set<string>(), pausedEventIds: new Set(options.paused ? [event.id] : []) })) };
  const service = new PrismChatService(gateway as never, access as never, reads(), store as never, autonomy as never, new PrismChatQuota());
  const ask = async (question: string, at: Date, onPreview?: (program: string) => void) => (await service.start('evt_1', { question }, {} as never, at))({ onPreview });
  return { service, gateway, access, store, turns, ask };
}

const pmcm = { id: 'user_joy', role: 'pmcm-admin', name: 'Joy' };
const coordinator = { id: 'user_ben', role: 'coordinator', coordinatorId: 'coord_on_event', name: 'Ben' };
const planningDay = new Date('2026-11-29T02:00:00.000Z');

function stringKeys(value: unknown, key = ''): string[] {
  if (typeof value === 'string') return [key];
  if (Array.isArray(value)) return value.flatMap((item) => stringKeys(item, key));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([child, item]) => stringKeys(item, child));
  return [];
}

const quoteAnswer = program(
  'root = Answer([intro, waiting, remind, wrong, money, more])',
  'intro = Text("One supplier still owes a quote for the flowers.")',
  'waiting = Records("Waiting for a quote", ["s3", "s99"])',
  'remind = Suggest("remind_supplier_to_quote", "s3")',
  'wrong = Suggest("remind_supplier_to_quote", "s2")',
  'money = Progress("payments_received")',
  'more = FollowUps(["Which payments are overdue?"])',
);

describe('P.R.I.S.M chat', () => {
  it('answers PMCM from fact packs, shows names the model never saw, and turns a reminder into a suggestion that asks first', async () => {
    const { store, turns, ask } = chatWith(() => quoteAnswer, pmcm);

    const answer = await ask('Who still owes us a quote?', planningDay);

    const [turn] = turns;
    expect(turn.tools).toEqual(['overview', 'suppliers', 'tasks', 'problems', 'guests', 'payments', 'compliance']);
    expect(JSON.stringify(turn.results)).not.toMatch(/Bright Lights|Bloom Florals|req_|0917/);
    expect(stringKeys(turn.input).filter((key) => !(AI_USE_CASE_REGISTRY['prism.chat'].freeTextKeys ?? []).includes(key))).toEqual([]);
    expect(turn.input).toMatchObject({ mode: 'planning', allowed: { actions: ['remind_supplier_to_quote'] } });
    expect(answer.mode).toBe('planning');
    expect(displayParts(answer.program)).toEqual([
      { name: 'Text', props: { text: 'One supplier still owes a quote for the flowers.' } },
      { name: 'Records', props: { title: 'Waiting for a quote', pack: 'suppliers', rows: [{ id: 'req_flowers', title: 'Bloom Florals', detail: 'Flowers · waiting for their quote, due Dec 1', flagged: false }] } },
      { name: 'Suggestion', props: { suggestion: expect.objectContaining({ label: 'Remind Bloom Florals about their quote', pending: true, steps: [{ step: 0, label: 'Remind Bloom Florals to send their Flowers quote' }] }) } },
      { name: 'Progress', props: { label: 'Payments received', done: 250_000, total: 500_000, unit: 'peso' } },
      { name: 'FollowUps', props: { options: ['Which payments are overdue?'] } },
    ]);
    expect(answer.summary).toContain('Waiting for a quote: Bloom Florals');
    expect(store.createSuggestion).toHaveBeenCalledTimes(1);
    expect(store.createSuggestion.mock.calls[0][0]).toMatchObject({ sourceKey: 'small-job:quote-reminder:req_flowers', changeType: 'normal', requestedBy: 'Joy' });
  });

  it('streams previews while the model writes: whole words, finished rows, and no suggestion until the checked final answer', async () => {
    const { store, ask } = chatWith(() => quoteAnswer, pmcm);
    const previews: ReturnType<typeof displayParts>[] = [];

    const answer = await ask('Who still owes us a quote?', planningDay, (shown) => previews.push(displayParts(shown)));

    const finalText = 'One supplier still owes a quote for the flowers.';
    expect(previews.length).toBeGreaterThan(1);
    expect(previews.flat().map((part) => part.name)).not.toContain('Suggestion');
    for (const part of previews.flat()) {
      if (part.name === 'Text') expect(finalText.startsWith(part.props.text) && [undefined, ' '].includes(finalText[part.props.text.length])).toBe(true);
      if (part.name === 'Records') expect(part.props.rows.map((row) => row.title)).toEqual(['Bloom Florals']);
    }
    expect(previews.some((parts) => parts.some((part) => part.name === 'Records'))).toBe(true);
    expect(displayParts(answer.program).map((part) => part.name)).toEqual(['Text', 'Records', 'Suggestion', 'Progress', 'FollowUps']);
    expect(store.createSuggestion).toHaveBeenCalledTimes(1);
  });

  it('refuses a program that reaches for queries or state, and stops previewing a draft that shows contact details', async () => {
    const reaching = chatWith(() => program('root = Answer([intro, rows])', 'intro = Text("Here you go.")', 'rows = Query("suppliers", {})'), pmcm);
    const refused = await reaching.ask('List every supplier', planningDay);
    expect(displayParts(refused.program)).toEqual([{ name: 'Limit', props: { text: "P.R.I.S.M can't answer right now. Try again in a few minutes." } }]);

    const leaking = chatWith(() => program('root = Answer([intro])', 'intro = Text("Ask the florist then email ana.cruz@example.org about the stage plan today.")'), pmcm);
    const previews: string[] = [];
    await leaking.ask('Who do I call?', planningDay, (shown) => previews.push(shown));
    expect(previews.length).toBeGreaterThan(0);
    expect(previews.join('\n')).not.toMatch(/@/);
  });

  it('lets a coordinator on the event ask only on the event day, about event-day facts, and reuses the late-supplier suggestion', async () => {
    const lateLights = () => program(
      'root = Answer([late, fix, remind, money])',
      'late = Alert("urgent", "The lights supplier is late.")',
      'fix = Suggest("handle_late_supplier", "s1")',
      'remind = Suggest("remind_supplier_to_quote", "s1")',
      'money = Progress("payments_received")',
    );

    const stranger = chatWith(lateLights, { ...coordinator, coordinatorId: 'coord_elsewhere' });
    await expect(stranger.ask('Who is late?', onTheDay)).rejects.toBeInstanceOf(ForbiddenException);
    expect(stranger.access.recordForbiddenAccess).toHaveBeenCalled();

    const early = chatWith(lateLights, coordinator);
    const tooEarly = await early.ask('Who is late?', weekBefore);
    expect(displayParts(tooEarly.program)).toEqual([{ name: 'Limit', props: { text: expect.stringContaining('12 hours') } }]);
    expect(early.gateway.run).not.toHaveBeenCalled();

    const onsite = chatWith(lateLights, coordinator);
    const first = await onsite.ask('Who is late?', onTheDay);
    const again = await onsite.ask('Who is late now?', new Date(onTheDay.getTime() + 60_000));

    expect(onsite.turns[0].tools).toEqual(['overview', 'suppliers', 'tasks', 'problems', 'guests']);
    expect(onsite.turns[0].results.overview).not.toHaveProperty('payments');
    expect(onsite.turns[0].results.suppliers).toMatchObject({ suppliers: [{ ref: 's1', category: 'Lights', late: true, dueAt: '14:00' }, { ref: 's2', arrival: 'arrived' }] });
    expect(first.mode).toBe('onsite');
    const shown = displayParts(first.program);
    expect(shown).toEqual([
      { name: 'Alert', props: { tone: 'urgent', text: 'The lights supplier is late.' } },
      { name: 'Suggestion', props: { suggestion: expect.objectContaining({ label: "Bright Lights Co. hasn't arrived", pending: true, steps: [
        { step: 0, label: "Log an urgent problem: Bright Lights Co. hasn't arrived" },
        { step: 1, label: 'Add a task to call Bright Lights Co. now' },
      ] }) } },
    ]);
    expect(onsite.store.rows.size).toBe(1);
    expect([...onsite.store.rows.values()][0]).toMatchObject({ sourceKey: 'event-day:late-supplier:req_lights', featureName: 'P.R.I.S.M event day', changeType: 'emergency' });
    expect(displayParts(again.program)[1]).toEqual(shown[1]);
  });

  it('suggests nothing while P.R.I.S.M is paused for the event', async () => {
    const { store, ask } = chatWith(() => program('root = Answer([remind])', 'remind = Suggest("remind_supplier_to_quote", "s3")'), pmcm, { paused: true });

    const answer = await ask('Remind the florist', planningDay);

    expect(displayParts(answer.program)).toEqual([{ name: 'Text', props: { text: "P.R.I.S.M couldn't find that in this event's records." } }]);
    expect(store.createSuggestion).not.toHaveBeenCalled();
  });

  it('answers one question at a time and at most thirty an hour per person', async () => {
    let release: () => void = () => undefined;
    const fine = () => program('root = Answer([done])', 'done = Text("Fine.")');
    const { gateway, ask } = chatWith(fine, pmcm);
    gateway.run.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ outcome: 'completed', output: { program: fine() } }); }));

    const slow = ask('First question', planningDay);
    await vi.waitFor(() => expect(gateway.run).toHaveBeenCalledTimes(1));
    const busy = await ask('Second question', planningDay);
    expect(displayParts(busy.program)).toEqual([{ name: 'Limit', props: { text: 'P.R.I.S.M is still answering your last question.' } }]);
    release();
    await expect(slow).resolves.toMatchObject({ questionsLeft: 29 });

    for (let asked = 1; asked < 30; asked += 1) await ask(`Question ${asked}`, planningDay);
    const spent = await ask('One more', planningDay);
    expect(spent.questionsLeft).toBe(0);
    expect(displayParts(spent.program)).toEqual([{ name: 'Limit', props: { text: expect.stringContaining('ask again at 11:00 AM') } }]);
    expect(gateway.run).toHaveBeenCalledTimes(30);
  });
});
