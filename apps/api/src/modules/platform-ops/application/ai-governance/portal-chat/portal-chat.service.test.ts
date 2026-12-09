import { ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PortalChatReadModel } from '@prism/contexts/read-models';
import type { PortalChatInput } from '@prism/types';
import type { AiToolHandler } from '../../../contracts/ai-governance/ai-gateway.port';
import { PrismChatQuota } from '../prism-chat/prism-chat-quota';
import { displayPortalParts } from './portal-chat-program';
import { PortalChatService, type PortalChatAsker } from './portal-chat.service';

const now = new Date('2026-12-09T02:00:00.000Z');

function reads(): PortalChatReadModel {
  return {
    clientInquiries: vi.fn(async () => [{ id: 'inq_2', eventName: 'Santos 50th Birthday', eventType: 'Birthday', eventDate: new Date('2027-03-01T00:00:00.000Z'), sentAt: new Date('2026-12-01T00:00:00.000Z'), state: 'waiting' as const, waitingForClient: true }]),
    clientEvents: vi.fn(async () => [{ id: 'evt_1', eventName: 'Santos-Reyes Wedding', eventType: 'Wedding', eventDate: new Date('2027-01-20T00:00:00.000Z'), stage: 'pre_planning', portal: 'unlocked' as const, proposalStatus: 'approved', conformeSigned: true, floorPlanStatus: 'submitted', confirmedSuppliers: 4 }]),
    clientPayments: vi.fn(async () => [
      { id: 'pay_1', eventId: 'evt_1', eventName: 'Santos-Reyes Wedding', eventDate: new Date('2027-01-20T00:00:00.000Z'), label: 'Down payment', amount: 150_000, remainingBalance: 0, dueDate: new Date('2026-11-01T00:00:00.000Z'), status: 'paid' },
      { id: 'pay_2', eventId: 'evt_1', eventName: 'Santos-Reyes Wedding', eventDate: new Date('2027-01-20T00:00:00.000Z'), label: 'Balance', amount: 350_000, remainingBalance: 350_000, dueDate: new Date('2026-12-05T00:00:00.000Z'), status: 'pending' },
    ]),
    supplierRequests: vi.fn(async () => [
      { id: 'req_1', eventName: 'Acme Gala', eventType: 'Corporate gala', eventDate: new Date('2027-02-02T00:00:00.000Z'), category: 'Lights', status: 'open', quoteDueAt: new Date('2026-12-12T00:00:00.000Z'), assignmentStatus: 'pending_confirmation', readinessStatus: 'not_requested', contractStatus: null, eventDayStatus: 'not_started', ingressAt: null, egressAt: null },
      { id: 'req_2', eventName: 'Santos-Reyes Wedding', eventType: 'Wedding', eventDate: new Date('2027-01-20T00:00:00.000Z'), category: 'Flowers', status: 'selected', quoteDueAt: null, assignmentStatus: 'confirmed', readinessStatus: 'pending', contractStatus: null, eventDayStatus: 'not_started', ingressAt: new Date('2027-01-20T01:00:00.000Z'), egressAt: new Date('2027-01-20T15:00:00.000Z') },
    ]),
    guestEvent: vi.fn(async (code: string) => (code.trim().toUpperCase() === 'SANTOS-WED-AB12'
      ? { eventName: 'Santos-Reyes Wedding', eventDate: new Date('2027-01-20T00:00:00.000Z'), venue: 'Garden Pavilion', startTime: '4:00 PM', segments: [{ id: 'seg_1', title: 'First dance', startsAt: new Date('2027-01-20T11:00:00.000Z'), endsAt: new Date('2027-01-20T11:15:00.000Z'), location: 'Main hall', status: 'planned' }] }
      : null)),
  };
}

type Turn = { input: PortalChatInput; tools: string[]; results: Record<string, string> };

function chat(answer: (turn: Turn) => string) {
  const turns: Turn[] = [];
  const gateway = {
    run: vi.fn(async (_useCase: string, input: PortalChatInput, call?: { tools?: readonly AiToolHandler[] }) => {
      const tools = call?.tools ?? [];
      const results: Record<string, string> = {};
      for (const tool of tools) results[tool.name] = await tool.execute({});
      const turn = { input, tools: tools.map((tool) => tool.name), results };
      turns.push(turn);
      return { outcome: 'completed', output: { program: answer(turn) } };
    }),
  };
  const access = {
    resolveActor: vi.fn((_input: unknown, verified: { actorRole: string; actorId: string; actorEmail: string }) => ({ id: verified.actorId, role: verified.actorRole, email: verified.actorEmail, name: 'Someone', explicit: true, verified: true })),
    requireActorRole: vi.fn(async (actor: { role: string }, roles: string[]) => {
      if (!roles.includes(actor.role)) throw new ForbiddenException(`${actor.role} cannot access P.R.I.S.M portal chat`);
    }),
  };
  const model = reads();
  const service = new PortalChatService(gateway as never, access as never, model, new PrismChatQuota());
  const ask = async (asker: PortalChatAsker, question: string, at = now) => (await service.start(asker, { question }, at))();
  return { ask, turns, gateway, model };
}

const client: PortalChatAsker = { audience: 'client', verified: { actorRole: 'client', actorId: 'user_ana', actorEmail: 'ana@example.com' } as never };
const supplier: PortalChatAsker = { audience: 'supplier', verified: { actorRole: 'supplier', actorId: 'user_lights', actorEmail: 'lights@example.com' } as never };
const guest = (accessCode: string, address = '10.0.0.7'): PortalChatAsker => ({ audience: 'guest', accessCode, address });
const visitor = (address = '203.0.113.9'): PortalChatAsker => ({ audience: 'public', address });

const program = (...lines: string[]) => lines.join('\n');

describe('Ask P.R.I.S.M in the portals', () => {
  it('answers a client from their own records, shows names the model never saw, and keeps one way to reach PMCM', async () => {
    const { ask, turns } = chat(() => program(
      'root = Answer([intro, due, someone, ask, again, more])',
      'intro = Text("Your balance is due.")',
      'due = Records("Still to pay", ["m2", "q1"])',
      'someone = Records("Not yours", ["b1"])',
      'ask = Contact("PMCM can confirm if you need more time.")',
      'again = Contact("Message PMCM.")',
      'more = FollowUps(["How do I report a payment?"])',
    ));

    const answer = await ask(client, 'When is my balance due?');
    const [turn] = turns;

    expect(turn.tools).toEqual(['guide', 'my_inquiries', 'my_events', 'my_payments']);
    expect(turn.input).toMatchObject({ audience: 'client', contact: 'pmcm_messages', today: '2026-12-09' });
    const seen = Object.values(turn.results).join('\n');
    expect(seen).not.toMatch(/Santos|Reyes|ana@example\.com/);
    expect(JSON.parse(turn.results.my_payments).payments[1]).toMatchObject({ ref: 'm2', amountLeft: 350_000, due: '2026-12-05', overdue: true, paid: false });
    expect(JSON.parse(turn.results.my_inquiries).inquiriesNotYetEvents[0]).toMatchObject({ eventType: 'Birthday', pmcmAskedForDetails: true });

    expect(displayPortalParts(answer.program)).toEqual([
      { name: 'Text', props: { text: 'Your balance is due.' } },
      { name: 'Records', props: { title: 'Still to pay', rows: [{ id: 'pay_2', title: 'Balance · Santos-Reyes Wedding', detail: '₱350,000 left · was due Dec 5, 2026', flagged: true }] } },
      { name: 'Contact', props: { reason: 'PMCM can confirm if you need more time.' } },
      { name: 'FollowUps', props: { options: ['How do I report a payment?'] } },
    ]);
    expect(answer.summary).toContain('Ask PMCM: PMCM can confirm');
    expect(answer.questionsLeft).toBe(29);
  });

  it('gives each portal only its own lookups and refuses the wrong role', async () => {
    const { ask, turns, model } = chat(() => program('root = Answer([intro])', 'intro = Text("Here you go.")'));

    await ask(supplier, 'Which quotes are due?');
    await ask(guest(' santos-wed-ab12 '), 'When is the first dance?');
    await ask(visitor(), 'How do I book PMCM?');

    expect(turns.map((turn) => turn.tools)).toEqual([
      ['guide', 'my_quote_requests', 'my_bookings'],
      ['guide', 'event_info', 'programme'],
      ['guide'],
    ]);
    expect(model.supplierRequests).toHaveBeenCalledTimes(1);
    expect(JSON.parse(turns[0].results.my_quote_requests).quoteRequests).toEqual([{ ref: 'q1', category: 'Lights', eventType: 'Corporate gala', eventDay: '2027-02-02', state: 'open', quoteDue: '2026-12-12', quoteDuePassed: false }]);
    expect(JSON.parse(turns[0].results.my_bookings).bookings[0]).toMatchObject({ ref: 'b1', category: 'Flowers', contract: 'not_uploaded', arriveAt: '09:00' });
    expect(JSON.parse(turns[1].results.programme).programme[0]).toMatchObject({ title: 'First dance', starts: '19:00', location: 'Main hall' });
    expect(JSON.parse(turns[2].results.guide).articles.map((article: { topic: string }) => article.topic)).toContain('Sending an inquiry');
    expect(JSON.parse(turns[2].results.guide).articles.map((article: { topic: string }) => article.topic)).not.toContain('Client portal: payments');

    await expect(ask({ audience: 'client', verified: { actorRole: 'supplier', actorId: 'user_lights', actorEmail: 'lights@example.com' } as never }, 'Show my payments')).rejects.toBeInstanceOf(ForbiddenException);
    expect(model.clientPayments).not.toHaveBeenCalled();
  });

  it('turns away unknown guest codes and slows down guessing', async () => {
    const { ask, gateway } = chat(() => program('root = Answer([intro])', 'intro = Text("Hi.")'));

    for (let attempt = 0; attempt < 30; attempt += 1) await expect(ask(guest(`WRONG-${attempt}`), 'Where is the venue?')).rejects.toBeInstanceOf(NotFoundException);
    const blocked = await ask(guest('SANTOS-WED-AB12'), 'Where is the venue?').catch((error: unknown) => error);

    expect(blocked).toBeInstanceOf(HttpException);
    expect((blocked as HttpException).getStatus()).toBe(429);
    expect(gateway.run).not.toHaveBeenCalled();
    await expect(ask(guest('SANTOS-WED-AB12', '10.0.0.8'), 'Where is the venue?')).resolves.toMatchObject({ questionsLeft: 39 });
  });

  it('limits visitors per network and offers PMCM when the model has nothing to say', async () => {
    const { ask, gateway } = chat(() => program('root = Answer([])'));

    const first = await ask(visitor(), 'What does PMCM do?');
    for (let question = 1; question < 10; question += 1) await ask(visitor(), 'What does PMCM do?');
    const eleventh = await ask(visitor(), 'What does PMCM do?');

    expect(displayPortalParts(first.program).map((part) => part.name)).toEqual(['Text', 'Contact']);
    expect(displayPortalParts(eleventh.program)).toEqual([{ name: 'Limit', props: { text: expect.stringContaining('You can ask again at') } }]);
    expect(gateway.run).toHaveBeenCalledTimes(10);
    expect((await ask(visitor('198.51.100.4'), 'What does PMCM do?')).questionsLeft).toBe(9);
  });
});
