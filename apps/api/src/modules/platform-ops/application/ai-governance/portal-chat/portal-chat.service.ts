import { HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import {
  PORTAL_CHAT_AUDIENCE_CONTACT,
  PORTAL_CHAT_AUDIENCE_PACKS,
  PORTAL_CHAT_LIMITS,
  PRISM_CHAT_LIMITS,
  askPrismChatSchema,
  portalChatInputSchema,
  prismChatLookupSchema,
  type AskPrismChatInput,
  type PortalChatAnswer,
  type PortalChatModelPart,
  type PortalChatPack,
  type PortalChatPart,
  type PrismChatRow,
  type PrismVerifiedEventActor,
} from '@prism/types';
import { PORTAL_CHAT_READ_MODEL, type PortalChatGuestEvent, type PortalChatReadModel, type PortalChatSupplierRequestRow } from '@prism/contexts/read-models';
import { AI_GATEWAY, type AiDraftEvent, type AiGateway, type AiToolHandler } from '../../../contracts/ai-governance/ai-gateway.port';
import { ChatPreview } from '../chat-program/chat-preview';
import { PrismChatQuota } from '../prism-chat/prism-chat-quota';
import { guideFor } from './portal-chat-guide';
import {
  bookingsPack,
  eventInfoPack,
  eventsPack,
  inquiriesPack,
  manilaDay,
  paymentsPack,
  programmePack,
  quoteRequestsPack,
  type PortalChatPackResult,
} from './portal-chat-packs';
import { displayPortalProgram, newPortalProgramDraft, portalProgramSummary, readPortalProgram } from './portal-chat-program';

export type PortalChatAsker =
  | { audience: 'client' | 'supplier'; verified: PrismVerifiedEventActor }
  | { audience: 'guest'; accessCode: string; address: string }
  | { audience: 'public'; address: string };

type Scoped =
  | { audience: 'client' | 'supplier'; actor: ResolvedEventOpsActor; key: string }
  | { audience: 'guest'; event: PortalChatGuestEvent; code: string; key: string }
  | { audience: 'public'; key: string };

const PUBLIC_POOL = 'public:*';

const PACK_DESCRIPTIONS: Record<PortalChatPack, string> = {
  guide: 'How PMCM, its events and this portal work: short articles written by PMCM. Use it for any how, what or why question.',
  my_inquiries: 'The person\'s inquiries that are not events yet: event type, date, when sent, and whether PMCM is reviewing it, asked for more details, or could not take it.',
  my_events: 'The person\'s events: type, date, days until, stage, whether the portal is full or briefing-and-proposal only, proposal status, whether the conforme is signed, floor plan status and how many suppliers are booked.',
  my_payments: 'The person\'s payment schedule: label, event date, amount, amount left, due date, paid and overdue.',
  my_quote_requests: 'The supplier\'s quote requests that are not booked: category, event type and date, state and quote due date.',
  my_bookings: 'The supplier\'s booked jobs: category, event date, assignment, readiness, contract status, event-day status and arrival and pack-up times.',
  event_info: 'This event\'s date, start time and venue.',
  programme: 'This event\'s programme: each part with its start and end time, place and status.',
};

const words = {
  busy: 'P.R.I.S.M is still answering your last question.',
  spent: (nextAt: Date) => `You've asked a lot of questions this hour. You can ask again at ${nextAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })}.`,
  crowded: 'P.R.I.S.M is busy right now. Try again in a little while.',
  unavailable: "P.R.I.S.M can't answer right now. Try again in a few minutes.",
  nothing: "P.R.I.S.M couldn't find an answer to that. PMCM can help.",
};

const addressKey = (address: string) => createHash('sha256').update(address || 'unknown').digest('hex').slice(0, 16);

class PortalChatSession {
  private readonly loads = new Map<PortalChatPack, Promise<PortalChatPackResult>>();
  private readonly rows = new Map<string, PrismChatRow>();
  private supplierLoad?: Promise<PortalChatSupplierRequestRow[]>;
  private lookups = 0;

  constructor(
    private readonly reads: PortalChatReadModel,
    readonly scoped: Scoped,
    readonly now: Date,
  ) {}

  row(ref: string) {
    return this.rows.get(ref);
  }

  tools(): AiToolHandler[] {
    return PORTAL_CHAT_AUDIENCE_PACKS[this.scoped.audience].map((pack) => ({
      name: pack,
      description: PACK_DESCRIPTIONS[pack],
      inputSchema: prismChatLookupSchema,
      execute: async () => {
        this.lookups += 1;
        if (this.lookups > PORTAL_CHAT_LIMITS.toolCalls) return JSON.stringify({ limit: 'No more lookups for this question. Answer with what you have.' });
        return JSON.stringify((await this.pack(pack)).model);
      },
    }));
  }

  private pack(pack: PortalChatPack) {
    let load = this.loads.get(pack);
    if (!load) {
      load = this.loadPack(pack).then((result) => {
        for (const [ref, row] of result.rows) this.rows.set(ref, row);
        return result;
      });
      this.loads.set(pack, load);
    }
    return load;
  }

  private supplierRequests(actor: ResolvedEventOpsActor) {
    this.supplierLoad ??= this.reads.supplierRequests(actor, PORTAL_CHAT_LIMITS.rowsPerPack);
    return this.supplierLoad;
  }

  private loadPack(pack: PortalChatPack): Promise<PortalChatPackResult> {
    const { scoped } = this;
    if (pack === 'guide') return Promise.resolve({ model: guideFor(scoped.audience), rows: [] });
    const load = this.loaders()[pack];
    return load ? load() : Promise.resolve({ model: {}, rows: [] });
  }

  private loaders(): Partial<Record<PortalChatPack, () => Promise<PortalChatPackResult>>> {
    const { scoped, now } = this;
    const limit = PORTAL_CHAT_LIMITS.rowsPerPack;
    switch (scoped.audience) {
      case 'client':
        return {
          my_inquiries: async () => inquiriesPack(await this.reads.clientInquiries(scoped.actor, limit)),
          my_events: async () => eventsPack(await this.reads.clientEvents(scoped.actor, limit), now),
          my_payments: async () => paymentsPack(await this.reads.clientPayments(scoped.actor, limit), now),
        };
      case 'supplier':
        return {
          my_quote_requests: async () => quoteRequestsPack(await this.supplierRequests(scoped.actor), now),
          my_bookings: async () => bookingsPack(await this.supplierRequests(scoped.actor), now),
        };
      case 'guest':
        return {
          event_info: async () => eventInfoPack(scoped.event, now),
          programme: async () => programmePack(scoped.event, now),
        };
      case 'public':
        return {};
    }
  }
}

export type PortalChatRunOptions = { signal?: AbortSignal; onPreview?: (program: string) => void };
export type PortalChatRun = (options?: PortalChatRunOptions) => Promise<PortalChatAnswer>;

@Injectable()
export class PortalChatService {
  constructor(
    @Inject(AI_GATEWAY) private readonly gateway: AiGateway,
    private readonly access: EventAccessPolicyService,
    @Inject(PORTAL_CHAT_READ_MODEL) private readonly reads: PortalChatReadModel,
    private readonly quota: PrismChatQuota,
  ) {}

  async start(asker: PortalChatAsker, ask: AskPrismChatInput, now = new Date()): Promise<PortalChatRun> {
    const scoped = await this.scope(asker, now);
    const question = askPrismChatSchema.parse(ask);
    return (options = {}) => this.ask(scoped, question, now, options);
  }

  private async scope(asker: PortalChatAsker, now: Date): Promise<Scoped> {
    if (asker.audience === 'public') return { audience: 'public', key: `public:${addressKey(asker.address)}` };
    if (asker.audience === 'guest') {
      const failures = `guest-code-failures:${addressKey(asker.address)}`;
      if (!this.quota.left(failures, now, PORTAL_CHAT_LIMITS.failedGuestCodesPerHour)) {
        throw new HttpException({ statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Too many guest requests. Try again shortly.' }, HttpStatus.TOO_MANY_REQUESTS);
      }
      const event = await this.reads.guestEvent(asker.accessCode, now);
      if (!event) {
        this.quota.spend(failures, now, PORTAL_CHAT_LIMITS.failedGuestCodesPerHour);
        throw new NotFoundException('Guest event code was not found');
      }
      const code = asker.accessCode.trim().toUpperCase();
      return { audience: 'guest', event, code, key: `guest:${addressKey(asker.address)}:${code}` };
    }
    const actor = this.access.resolveActor({}, asker.verified);
    const role = asker.audience === 'client' ? OpsUserRole.Client : OpsUserRole.Supplier;
    await this.access.requireActorRole(actor, [role], 'P.R.I.S.M portal chat');
    return { audience: asker.audience, actor, key: `${asker.audience}:${actor.id ?? actor.email ?? actor.name}` };
  }

  private async ask(scoped: Scoped, ask: AskPrismChatInput, now: Date, options: PortalChatRunOptions): Promise<PortalChatAnswer> {
    const perHour = PORTAL_CHAT_LIMITS.questionsPerHour[scoped.audience];
    const turn = this.quota.begin(scoped.key, now, perHour);
    if (!turn.granted) return this.limited(turn.reason === 'busy' ? words.busy : words.spent(turn.nextAt), scoped, now);
    try {
      if (!this.sharedPoolOpen(scoped, now)) return this.limited(words.crowded, scoped, now);
      return await this.answer(new PortalChatSession(this.reads, scoped, now), ask, options);
    } finally {
      turn.finish();
    }
  }

  private sharedPoolOpen(scoped: Scoped, now: Date) {
    if (scoped.audience === 'public') return this.quota.spend(PUBLIC_POOL, now, PORTAL_CHAT_LIMITS.publicQuestionsPerHourOverall);
    if (scoped.audience === 'guest') return this.quota.spend(`guest-event:${scoped.code}`, now, PORTAL_CHAT_LIMITS.guestQuestionsPerHourPerEvent);
    return true;
  }

  private async answer(session: PortalChatSession, ask: AskPrismChatInput, options: PortalChatRunOptions): Promise<PortalChatAnswer> {
    const { scoped, now } = session;
    const input = portalChatInputSchema.parse({
      question: ask.question,
      history: (ask.history ?? []).slice(-PRISM_CHAT_LIMITS.historyTurns),
      audience: scoped.audience,
      today: manilaDay(now),
      contact: PORTAL_CHAT_AUDIENCE_CONTACT[scoped.audience],
    });
    const preview = options.onPreview
      ? new ChatPreview<PortalChatModelPart>(newPortalProgramDraft(), async (parts) => {
        const shown = this.render(parts, session);
        return shown.length ? displayPortalProgram(shown) : null;
      }, options.onPreview)
      : null;
    const result = await this.gateway.run('portal.chat', input, {
      tools: session.tools(),
      ...(options.signal ? { signal: options.signal } : {}),
      ...(preview ? { onDraft: (draft: AiDraftEvent) => preview.onDraft(draft) } : {}),
    });
    await preview?.close();
    const parts = result.outcome === 'completed' ? readPortalProgram(result.output.program) : null;
    if (!parts) return this.limited(words.unavailable, scoped, now);
    const shown = this.render(parts, session);
    return this.answered(shown.length ? shown : [{ name: 'Text', props: { text: words.nothing } }, { name: 'Contact', props: { reason: 'PMCM can answer this.' } }], scoped, now);
  }

  private render(parts: PortalChatModelPart[], session: PortalChatSession): PortalChatPart[] {
    const rendered: PortalChatPart[] = [];
    let followUps: PortalChatPart | null = null;
    let contact = false;
    for (const part of parts) {
      if (part.name === 'FollowUps') {
        followUps = part;
        continue;
      }
      if (part.name === 'Contact') {
        if (contact) continue;
        contact = true;
      }
      if (part.name === 'Records') {
        const rows = part.props.refs.flatMap((ref) => session.row(ref) ?? []);
        if (rows.length) rendered.push({ name: 'Records', props: { title: part.props.title, rows } });
        continue;
      }
      rendered.push(part);
    }
    return followUps ? [...rendered, followUps] : rendered;
  }

  private answered(parts: PortalChatPart[], scoped: Scoped, now: Date): PortalChatAnswer {
    return {
      program: displayPortalProgram(parts),
      summary: portalProgramSummary(parts, PRISM_CHAT_LIMITS.answerChars),
      questionsLeft: this.quota.left(scoped.key, now, PORTAL_CHAT_LIMITS.questionsPerHour[scoped.audience]),
    };
  }

  private limited(text: string, scoped: Scoped, now: Date): PortalChatAnswer {
    return this.answered([{ name: 'Limit', props: { text } }], scoped, now);
  }
}
