import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import {
  AI_EVENT_DAY_FEATURE,
  AI_SMALL_JOBS_FEATURE,
  PRISM_CHAT_LIMITS,
  aiActionLabel,
  aiEventDayWords,
  aiQuoteReminderWords,
  askPrismChatSchema,
  prismChatInputSchema,
  prismChatLookupSchema,
  type AiAction,
  type AskPrismChatInput,
  type PrismChatAction,
  type PrismChatAnswer,
  type PrismChatBlock,
  type PrismChatModelBlock,
  type PrismChatPack,
  type PrismChatSuggestion,
  type PrismVerifiedEventActor,
} from '@prism/types';
import {
  PRISM_CHAT_READ_MODEL,
  type PrismChatCounts,
  type PrismChatEventFacts,
  type PrismChatGuestCounts,
  type PrismChatReadModel,
  type PrismChatSupplierRow,
} from '@prism/contexts/read-models';
import { AI_GATEWAY, type AiGateway, type AiToolHandler } from '../../../contracts/ai-governance/ai-gateway.port';
import {
  AI_ACTION_RUN_STORE,
  AI_AUTONOMY_SETTINGS,
  type AiActionRunStore,
  type AiAutonomySettingsStore,
  type AiSuggestionRecord,
} from '../../../contracts/ai-governance/ai-action-run-store.port';
import {
  chatScope,
  compliancePack,
  guestsPack,
  hoursUntilEvent,
  isOnsiteWindow,
  overviewPack,
  paymentsPack,
  problemsPack,
  progressBlock,
  suppliersPack,
  tasksPack,
  type PrismChatPackResult,
  type PrismChatRecord,
  type PrismChatScope,
} from './prism-chat-packs';
import { PrismChatQuota } from './prism-chat-quota';

const LATE_SUPPLIER_DECIDE_MS = 15 * 60 * 1000;
const REMINDER_DECIDE_MS = 72 * 60 * 60 * 1000;
const MAX_ACTIONS_PER_ANSWER = 2;
const PENDING = 'pending_human_approval';

const PACK_DESCRIPTIONS: Record<PrismChatPack, string> = {
  overview: 'Phase, event day, and counts of suppliers, tasks and payments for this event.',
  suppliers: 'Each supplier request: category, whether it is waiting for a quote or booked, and on the event day whether the supplier has arrived.',
  tasks: 'Open event-day tasks: title, priority, role, due time and whether overdue.',
  problems: 'Open urgent problems: title, severity, status and the time they should be fixed by.',
  guests: 'Expected guests, guests checked in and check-ins in the last hour.',
  payments: 'Unpaid client payment milestones: label, amount left, due date and whether overdue.',
  compliance: 'Open compliance items from the latest check: title, severity and phase.',
};

const words = {
  outsideOnsite: 'On the event day, coordinators can ask P.R.I.S.M from 12 hours before the event day starts until 12 hours after it ends.',
  busy: 'P.R.I.S.M is still answering your last question.',
  spent: (nextAt: Date) => `You've asked ${PRISM_CHAT_LIMITS.questionsPerHour} questions this hour. You can ask again at ${nextAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })}.`,
  unavailable: "P.R.I.S.M can't answer right now. Try again in a few minutes.",
  nothing: "P.R.I.S.M couldn't find that in this event's records.",
  lookupLimit: 'No more lookups for this question. Answer with what you have.',
};

class ChatSession {
  private readonly packs = new Map<PrismChatPack, Promise<PrismChatPackResult>>();
  private readonly records = new Map<string, PrismChatRecord>();
  private countsLoad?: Promise<PrismChatCounts>;
  private guestsLoad?: Promise<PrismChatGuestCounts>;
  private lookups = 0;

  constructor(
    private readonly reads: PrismChatReadModel,
    readonly event: PrismChatEventFacts,
    readonly scope: PrismChatScope,
    readonly now: Date,
  ) {}

  counts() {
    this.countsLoad ??= this.reads.findCounts(this.event.id);
    return this.countsLoad;
  }

  guests() {
    this.guestsLoad ??= this.reads.findGuests(this.event.id, this.now);
    return this.guestsLoad;
  }

  record(ref: string) {
    return this.records.get(ref);
  }

  tools(): AiToolHandler[] {
    return this.scope.packs.map((pack) => ({
      name: pack,
      description: PACK_DESCRIPTIONS[pack],
      inputSchema: prismChatLookupSchema,
      execute: async () => {
        this.lookups += 1;
        if (this.lookups > PRISM_CHAT_LIMITS.toolCalls) return JSON.stringify({ limit: words.lookupLimit });
        const result = await this.pack(pack);
        return JSON.stringify(result.model);
      },
    }));
  }

  private pack(pack: PrismChatPack) {
    let load = this.packs.get(pack);
    if (!load) {
      load = this.loadPack(pack).then((result) => {
        for (const [ref, record] of result.records) this.records.set(ref, record);
        return result;
      });
      this.packs.set(pack, load);
    }
    return load;
  }

  private async loadPack(pack: PrismChatPack): Promise<PrismChatPackResult> {
    const { event, now, scope } = this;
    const limit = PRISM_CHAT_LIMITS.rowsPerPack;
    switch (pack) {
      case 'overview': return overviewPack(event, await this.counts(), scope, now);
      case 'suppliers': return suppliersPack(await this.reads.findSuppliers(event.id, limit), scope.mode, now);
      case 'tasks': return tasksPack(await this.reads.findOpenTasks(event.id, limit), now);
      case 'problems': return problemsPack(await this.reads.findOpenProblems(event.id, limit), now);
      case 'guests': return guestsPack(await this.guests());
      case 'payments': return paymentsPack(await this.reads.findUnpaidPayments(event.id, limit), now);
      case 'compliance': return compliancePack(await this.reads.findOpenCompliance(event.id, limit));
    }
  }
}

function recordsBlock(block: Extract<PrismChatModelBlock, { kind: 'records' }>, session: ChatSession): PrismChatBlock | null {
  const records = block.refs.flatMap((ref) => session.record(ref) ?? []);
  const pack = records[0]?.pack;
  const rows = records.filter((record) => record.pack === pack).map((record) => record.row);
  return pack && rows.length ? { kind: 'records', title: block.title, pack, rows } : null;
}

@Injectable()
export class PrismChatService {
  constructor(
    @Inject(AI_GATEWAY) private readonly gateway: AiGateway,
    private readonly access: EventAccessPolicyService,
    @Inject(PRISM_CHAT_READ_MODEL) private readonly reads: PrismChatReadModel,
    @Inject(AI_ACTION_RUN_STORE) private readonly suggestions: AiActionRunStore,
    @Inject(AI_AUTONOMY_SETTINGS) private readonly autonomy: AiAutonomySettingsStore,
    private readonly quota: PrismChatQuota,
  ) {}

  async ask(eventId: string, ask: AskPrismChatInput, verified: PrismVerifiedEventActor, now = new Date()): Promise<PrismChatAnswer> {
    const actor = this.access.resolveActor({}, verified);
    const event = await this.requireChatEvent(eventId, actor);
    const asker = actor.id ?? actor.email ?? actor.name;
    const paused = (await this.autonomy.read()).pausedEventIds.has(eventId);
    const scope = chatScope(actor.role === OpsUserRole.Coordinator ? 'coordinator' : 'pmcm', isOnsiteWindow(event.eventDate, now), !event.archived && !paused);
    if (!scope) return this.limited('onsite', words.outsideOnsite, asker, now);

    const turn = this.quota.begin(asker, now);
    if (!turn.granted) return this.limited(scope.mode, turn.reason === 'busy' ? words.busy : words.spent(turn.nextAt), asker, now);
    try {
      return await this.answer(new ChatSession(this.reads, event, scope, now), askPrismChatSchema.parse(ask), actor, asker);
    } finally {
      turn.finish();
    }
  }

  private async requireChatEvent(eventId: string, actor: ResolvedEventOpsActor) {
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.Coordinator], 'P.R.I.S.M chat', eventId);
    const event = await this.reads.findEvent(eventId);
    if (!event) throw new NotFoundException('Event not found');
    const onEvent = Boolean(actor.coordinatorId && event.coordinatorIds.includes(actor.coordinatorId));
    if (actor.role === OpsUserRole.Coordinator && !onEvent) {
      await this.access.recordForbiddenAccess(actor, 'P.R.I.S.M chat', eventId);
      throw new ForbiddenException('Only coordinators on this event can ask P.R.I.S.M about it');
    }
    return event;
  }

  private async answer(session: ChatSession, ask: AskPrismChatInput, actor: ResolvedEventOpsActor, asker: string): Promise<PrismChatAnswer> {
    const { event, scope, now } = session;
    const input = prismChatInputSchema.parse({
      question: ask.question,
      history: (ask.history ?? []).slice(-PRISM_CHAT_LIMITS.historyTurns),
      mode: scope.mode,
      event: { eventType: event.eventType.slice(0, 120), phase: event.phase.slice(0, 40), hoursUntilEvent: hoursUntilEvent(event.eventDate, now) },
      allowed: { measures: [...scope.measures], actions: [...scope.actions] },
    });
    const result = await this.gateway.run('prism.chat', input, { tools: session.tools() });
    if (result.outcome !== 'completed') return this.limited(scope.mode, words.unavailable, asker, now);
    const blocks = await this.render(result.output.blocks, session, actor);
    return { mode: scope.mode, blocks: blocks.length ? blocks : [{ kind: 'text', text: words.nothing }], questionsLeft: this.quota.left(asker, now) };
  }

  private limited(mode: PrismChatAnswer['mode'], text: string, asker: string, now: Date): PrismChatAnswer {
    return { mode, blocks: [{ kind: 'limit', text }], questionsLeft: this.quota.left(asker, now) };
  }

  private async render(blocks: PrismChatModelBlock[], session: ChatSession, actor: ResolvedEventOpsActor): Promise<PrismChatBlock[]> {
    const rendered: PrismChatBlock[] = [];
    let actions = 0;
    let choices: PrismChatBlock | null = null;
    for (const block of blocks) {
      if (block.kind === 'choices') {
        choices = block;
        continue;
      }
      if (block.kind === 'action' && actions >= MAX_ACTIONS_PER_ANSWER) continue;
      const shown = await this.renderBlock(block, session, actor);
      if (!shown) continue;
      if (shown.kind === 'action') actions += 1;
      rendered.push(shown);
    }
    return choices ? [...rendered, choices] : rendered;
  }

  private async renderBlock(block: Exclude<PrismChatModelBlock, { kind: 'choices' }>, session: ChatSession, actor: ResolvedEventOpsActor): Promise<PrismChatBlock | null> {
    switch (block.kind) {
      case 'text':
      case 'alert':
      case 'checklist':
        return block;
      case 'records':
        return recordsBlock(block, session);
      case 'progress':
        return session.scope.measures.includes(block.measure) ? progressBlock(block.measure, await session.counts(), await session.guests()) : null;
      case 'action':
        return this.actionBlock(block, session, actor);
    }
  }

  private async actionBlock(block: Extract<PrismChatModelBlock, { kind: 'action' }>, session: ChatSession, actor: ResolvedEventOpsActor): Promise<PrismChatBlock | null> {
    if (!session.scope.actions.includes(block.action)) return null;
    const record = session.record(block.ref);
    if (record?.pack !== 'suppliers') return null;
    const suggestion = await this.suggest(block.action, record.supplier, session, actor);
    return suggestion ? { kind: 'action', suggestion } : null;
  }

  private async suggest(action: PrismChatAction, supplier: PrismChatSupplierRow, session: ChatSession, actor: ResolvedEventOpsActor): Promise<PrismChatSuggestion | null> {
    const { event, now } = session;
    if (action === 'handle_late_supplier') {
      if (!supplier.booked || supplier.eventDayStatus !== 'late' || !supplier.ingressAt) return null;
      const facts = { requestId: supplier.id, supplierName: supplier.supplierName, category: supplier.category, ingressAt: supplier.ingressAt.toISOString(), eventName: event.eventName };
      return this.findOrCreate({
        sourceKey: `event-day:late-supplier:${supplier.id}`,
        eventId: event.id,
        featureName: AI_EVENT_DAY_FEATURE,
        changeType: 'emergency',
        proposedActions: [
          { kind: 'log_urgent_issue', eventId: event.id, requestId: supplier.id, supplierName: supplier.supplierName, category: supplier.category },
          { kind: 'ask_to_call_supplier', eventId: event.id, requestId: supplier.id, supplierName: supplier.supplierName },
        ],
        expiresAt: new Date(now.getTime() + LATE_SUPPLIER_DECIDE_MS),
        facts,
        requestedBy: actor.name,
      }, now);
    }
    if (!supplier.awaitingQuote || !supplier.quoteDueAt || supplier.quoteDueAt <= now) return null;
    const dueAt = supplier.quoteDueAt.toISOString();
    return this.findOrCreate({
      sourceKey: `small-job:quote-reminder:${supplier.id}`,
      eventId: event.id,
      featureName: AI_SMALL_JOBS_FEATURE,
      changeType: 'normal',
      proposedActions: [{ kind: 'remind_supplier_to_quote', eventId: event.id, requestId: supplier.id, supplierName: supplier.supplierName, category: supplier.category, dueAt }],
      expiresAt: new Date(Math.min(now.getTime() + REMINDER_DECIDE_MS, supplier.quoteDueAt.getTime())),
      facts: { requestId: supplier.id, supplierName: supplier.supplierName, category: supplier.category, dueAt },
      requestedBy: actor.name,
    }, now);
  }

  private async findOrCreate(input: Parameters<AiActionRunStore['createSuggestion']>[0], now: Date): Promise<PrismChatSuggestion | null> {
    const id = await this.suggestions.createSuggestion(input);
    const suggestion = id ? await this.suggestions.findSuggestion(id) : await this.suggestions.findSuggestionBySource(input.sourceKey);
    return suggestion ? chatSuggestion(suggestion, now) : null;
  }
}

export function chatSuggestion(suggestion: AiSuggestionRecord, now: Date): PrismChatSuggestion {
  const reminder = suggestion.proposedActions.find((action): action is Extract<AiAction, { kind: 'remind_supplier_to_quote' }> => action.kind === 'remind_supplier_to_quote');
  const { label, why } = suggestion.featureName === AI_EVENT_DAY_FEATURE || !reminder ? aiEventDayWords(suggestion.facts) : aiQuoteReminderWords(reminder);
  return {
    id: suggestion.id,
    label,
    why,
    decideBy: suggestion.expiresAt?.toISOString() ?? null,
    pending: suggestion.status === PENDING && (!suggestion.expiresAt || suggestion.expiresAt > now),
    steps: suggestion.proposedActions.map((action, step) => ({ step, label: aiActionLabel(action) })),
  };
}
