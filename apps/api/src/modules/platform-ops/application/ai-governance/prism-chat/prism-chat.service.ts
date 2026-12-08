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
  type PrismChatModelPart,
  type PrismChatPack,
  type PrismChatPart,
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
import { AI_GATEWAY, type AiDraftEvent, type AiGateway, type AiToolHandler } from '../../../contracts/ai-governance/ai-gateway.port';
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
  progressProps,
  suppliersPack,
  tasksPack,
  type PrismChatPackResult,
  type PrismChatRecord,
  type PrismChatScope,
} from './prism-chat-packs';
import { PrismChatQuota } from './prism-chat-quota';
import { containsPii } from '../gateway/pii-redaction';
import { ProgramDraft, displayProgram, programSummary, readProgram } from './prism-chat-program';

const LATE_SUPPLIER_DECIDE_MS = 15 * 60 * 1000;
const REMINDER_DECIDE_MS = 72 * 60 * 60 * 1000;
const MAX_ACTIONS_PER_ANSWER = 2;
const PENDING = 'pending_human_approval';
const PREVIEW_GAP_MS = 120;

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

function recordsPart(props: Extract<PrismChatModelPart, { name: 'Records' }>['props'], session: ChatSession): PrismChatPart | null {
  const records = props.refs.flatMap((ref) => session.record(ref) ?? []);
  const pack = records[0]?.pack;
  const rows = records.filter((record) => record.pack === pack).map((record) => record.row);
  return pack && rows.length ? { name: 'Records', props: { title: props.title, pack, rows } } : null;
}

function wholeWords(text: string) {
  return text.slice(0, Math.max(0, text.lastIndexOf(' '))).trimEnd();
}

function previewPart({ part, partial }: { part: PrismChatModelPart; partial: boolean }): PrismChatModelPart | null {
  if (!partial) return part;
  if (part.name === 'Text' || part.name === 'Alert') {
    const text = wholeWords(part.props.text);
    return text ? { ...part, props: { ...part.props, text } } as PrismChatModelPart : null;
  }
  return null;
}

class ChatPreview {
  private readonly draft = new ProgramDraft();
  private running: Promise<void> | null = null;
  private dirty = false;
  private closed = false;
  private shown = '';

  constructor(
    private readonly render: (parts: PrismChatModelPart[]) => Promise<string | null>,
    private readonly show: (program: string) => void,
  ) {}

  onDraft(event: AiDraftEvent) {
    if (this.closed) return;
    if (event.type === 'start') this.draft.restart();
    else this.draft.append(event.text);
    this.dirty = true;
    this.running ??= this.flush().finally(() => {
      this.running = null;
    });
  }

  async close() {
    this.closed = true;
    await this.running;
  }

  private async flush() {
    while (this.dirty && !this.closed) {
      this.dirty = false;
      const parts = containsPii(this.draft.program()) ? null : this.draft.parts();
      if (!parts) {
        this.closed = true;
        return;
      }
      const program = await this.render(parts.flatMap((part) => previewPart(part) ?? []));
      if (!program || program === this.shown || this.closed) continue;
      this.shown = program;
      this.show(program);
      await new Promise((resolve) => setTimeout(resolve, PREVIEW_GAP_MS));
    }
  }
}

export type PrismChatRunOptions = { signal?: AbortSignal; onPreview?: (program: string) => void };
export type PrismChatRun = (options?: PrismChatRunOptions) => Promise<PrismChatAnswer>;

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

  async start(eventId: string, ask: AskPrismChatInput, verified: PrismVerifiedEventActor, now = new Date()): Promise<PrismChatRun> {
    const actor = this.access.resolveActor({}, verified);
    const event = await this.requireChatEvent(eventId, actor);
    return (options = {}) => this.ask(event, askPrismChatSchema.parse(ask), actor, now, options);
  }

  private async ask(event: PrismChatEventFacts, ask: AskPrismChatInput, actor: ResolvedEventOpsActor, now: Date, options: PrismChatRunOptions): Promise<PrismChatAnswer> {
    const asker = actor.id ?? actor.email ?? actor.name;
    const paused = (await this.autonomy.read()).pausedEventIds.has(event.id);
    const scope = chatScope(actor.role === OpsUserRole.Coordinator ? 'coordinator' : 'pmcm', isOnsiteWindow(event.eventDate, now), !event.archived && !paused);
    if (!scope) return this.limited('onsite', words.outsideOnsite, asker, now);

    const turn = this.quota.begin(asker, now);
    if (!turn.granted) return this.limited(scope.mode, turn.reason === 'busy' ? words.busy : words.spent(turn.nextAt), asker, now);
    try {
      return await this.answer(new ChatSession(this.reads, event, scope, now), ask, actor, asker, options);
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

  private async answer(session: ChatSession, ask: AskPrismChatInput, actor: ResolvedEventOpsActor, asker: string, options: PrismChatRunOptions): Promise<PrismChatAnswer> {
    const { event, scope, now } = session;
    const input = prismChatInputSchema.parse({
      question: ask.question,
      history: (ask.history ?? []).slice(-PRISM_CHAT_LIMITS.historyTurns),
      mode: scope.mode,
      event: { eventType: event.eventType.slice(0, 120), phase: event.phase.slice(0, 40), hoursUntilEvent: hoursUntilEvent(event.eventDate, now) },
      allowed: { measures: [...scope.measures], actions: [...scope.actions] },
    });
    const preview = options.onPreview
      ? new ChatPreview(async (parts) => {
        const shown = await this.render(parts, session, actor, true);
        return shown.length ? displayProgram(shown) : null;
      }, options.onPreview)
      : null;
    const result = await this.gateway.run('prism.chat', input, {
      tools: session.tools(),
      ...(options.signal ? { signal: options.signal } : {}),
      ...(preview ? { onDraft: (draft: AiDraftEvent) => preview.onDraft(draft) } : {}),
    });
    await preview?.close();
    const parts = result.outcome === 'completed' ? readProgram(result.output.program) : null;
    if (!parts) return this.limited(scope.mode, words.unavailable, asker, now);
    const shown = await this.render(parts, session, actor, false);
    return this.answered(scope.mode, shown.length ? shown : [{ name: 'Text', props: { text: words.nothing } }], asker, now);
  }

  private answered(mode: PrismChatAnswer['mode'], parts: PrismChatPart[], asker: string, now: Date): PrismChatAnswer {
    return { mode, program: displayProgram(parts), summary: programSummary(parts, PRISM_CHAT_LIMITS.answerChars), questionsLeft: this.quota.left(asker, now) };
  }

  private limited(mode: PrismChatAnswer['mode'], text: string, asker: string, now: Date): PrismChatAnswer {
    return this.answered(mode, [{ name: 'Limit', props: { text } }], asker, now);
  }

  private async render(parts: PrismChatModelPart[], session: ChatSession, actor: ResolvedEventOpsActor, preview: boolean): Promise<PrismChatPart[]> {
    const rendered: PrismChatPart[] = [];
    let suggestions = 0;
    let followUps: PrismChatPart | null = null;
    for (const part of parts) {
      if (part.name === 'FollowUps') {
        followUps = part;
        continue;
      }
      if (part.name === 'Suggest' && (preview || suggestions >= MAX_ACTIONS_PER_ANSWER)) continue;
      const shown = await this.renderPart(part, session, actor);
      if (!shown) continue;
      if (shown.name === 'Suggestion') suggestions += 1;
      rendered.push(shown);
    }
    return followUps ? [...rendered, followUps] : rendered;
  }

  private async renderPart(part: Exclude<PrismChatModelPart, { name: 'FollowUps' }>, session: ChatSession, actor: ResolvedEventOpsActor): Promise<PrismChatPart | null> {
    switch (part.name) {
      case 'Text':
      case 'Alert':
      case 'Checklist':
        return part;
      case 'Records':
        return recordsPart(part.props, session);
      case 'Progress':
        return this.progressPart(part.props.measure, session);
      case 'Suggest':
        return this.suggestionPart(part.props, session, actor);
    }
  }

  private async progressPart(measure: Extract<PrismChatModelPart, { name: 'Progress' }>['props']['measure'], session: ChatSession): Promise<PrismChatPart | null> {
    if (!session.scope.measures.includes(measure)) return null;
    const props = progressProps(measure, await session.counts(), await session.guests());
    return props ? { name: 'Progress', props } : null;
  }

  private async suggestionPart(props: Extract<PrismChatModelPart, { name: 'Suggest' }>['props'], session: ChatSession, actor: ResolvedEventOpsActor): Promise<PrismChatPart | null> {
    if (!session.scope.actions.includes(props.action)) return null;
    const record = session.record(props.ref);
    if (record?.pack !== 'suppliers') return null;
    const suggestion = await this.suggest(props.action, record.supplier, session, actor);
    return suggestion ? { name: 'Suggestion', props: { suggestion } } : null;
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
