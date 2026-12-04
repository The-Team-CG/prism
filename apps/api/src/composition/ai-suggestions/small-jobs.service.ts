import { Inject, Injectable, Logger } from '@nestjs/common';
import { AI_ACTION_RUN_STORE, AI_AUTONOMY_SETTINGS, type AiActionRunStore, type AiAutonomySettingsStore } from '@prism/contexts/platform-ops';
import { AI_SMALL_JOBS_READ_MODEL, type AiSmallJobsReadModel, type QuoteAwaitingReply } from '@prism/contexts/read-models';
import { AI_ACTION_CATALOG, AI_SMALL_JOBS_FEATURE, type AiAction } from '@prism/types';
import { AiSuggestionService } from './ai-suggestion.service';
import { PRISM_ACTOR } from './prism-actor';

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH = 50;
const REMINDER_KIND = 'remind_supplier_to_quote' as const;

@Injectable()
export class SmallJobsService {
  private readonly logger = new Logger(SmallJobsService.name);

  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(AI_AUTONOMY_SETTINGS) private readonly settings: AiAutonomySettingsStore,
    @Inject(AI_SMALL_JOBS_READ_MODEL) private readonly reads: AiSmallJobsReadModel,
    private readonly suggestions: AiSuggestionService,
  ) {}

  async remindSuppliersAwaitingQuotes(now = new Date()): Promise<{ ranOnItsOwn: number; askedFirst: number }> {
    const quotes = await this.reads.findQuotesAwaitingReply({ dueBefore: new Date(now.getTime() + DAY_MS), requestedBefore: new Date(now.getTime() - DAY_MS), now, limit: BATCH });
    if (quotes.length === 0) return { ranOnItsOwn: 0, askedFirst: 0 };
    const settings = await this.settings.read();
    let doneToday = await this.store.countRunsSince(REMINDER_KIND, PRISM_ACTOR.name, new Date(now.getTime() - DAY_MS));
    const counts = { ranOnItsOwn: 0, askedFirst: 0 };
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; each quote request gets one reminder through its unique source key.
    for (const quote of quotes) {
      if (settings.pausedEventIds.has(quote.eventId)) continue;
      const onItsOwn = settings.standardChanges && !settings.askFirst.has(REMINDER_KIND) && doneToday < AI_ACTION_CATALOG[REMINDER_KIND].dailyCap;
      const outcome = await this.remind(quote, onItsOwn);
      if (outcome === 'ran') doneToday += 1;
      if (outcome) counts[outcome === 'ran' ? 'ranOnItsOwn' : 'askedFirst'] += 1;
    }
    return counts;
  }

  private async remind(quote: QuoteAwaitingReply, onItsOwn: boolean): Promise<'ran' | 'asked' | null> {
    const action: AiAction = { kind: REMINDER_KIND, eventId: quote.eventId, requestId: quote.requestId, supplierName: quote.supplierName, category: quote.category, dueAt: quote.dueDate.toISOString() };
    const id = await this.store.createSuggestion({
      sourceKey: `small-job:quote-reminder:${quote.requestId}`,
      eventId: quote.eventId,
      featureName: AI_SMALL_JOBS_FEATURE,
      changeType: onItsOwn ? 'standard' : 'normal',
      proposedActions: [action],
      expiresAt: quote.dueDate,
      facts: { requestId: quote.requestId, supplierName: quote.supplierName, category: quote.category, dueAt: quote.dueDate.toISOString() },
      requestedBy: PRISM_ACTOR.name,
    });
    if (!id) return null;
    if (!onItsOwn) return 'asked';
    try {
      await this.suggestions.runOnItsOwn(id);
      return 'ran';
    } catch (error) {
      this.logger.warn(`Small job ${id} did not run: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }
}
