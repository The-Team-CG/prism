import { Inject, Injectable, Logger } from '@nestjs/common';
import { AI_ACTION_RUN_STORE, type AiActionRunStore, type AiSuggestionRecord } from '@prism/contexts/platform-ops';
import { AI_PRACTICES_READ_MODEL, AI_SMALL_JOBS_READ_MODEL, type AiPracticesReadModel, type AiSmallJobsReadModel } from '@prism/contexts/read-models';
import { AI_SMALL_JOBS_FEATURE, AI_STAGE_TARGETS_FEATURE, type AiAction, type AiVerifiedOutcome } from '@prism/types';

const BATCH = 50;

export function followUpAt(featureName: string, actions: readonly AiAction[]): Date | null {
  const [action] = actions;
  if (featureName === AI_SMALL_JOBS_FEATURE && action?.kind === 'remind_supplier_to_quote') return new Date(action.dueAt);
  if (featureName === AI_STAGE_TARGETS_FEATURE && action?.kind === 'tell_client_still_reviewing') return new Date(action.replyBy);
  return null;
}

export function followUpOutcome(action: AiAction, answeredAt: Date | null): AiVerifiedOutcome | null {
  if (action.kind === 'remind_supplier_to_quote') return answeredAt && answeredAt <= new Date(action.dueAt) ? 'quote_on_time' : 'quote_missed';
  if (action.kind === 'tell_client_still_reviewing') return answeredAt && answeredAt <= new Date(action.replyBy) ? 'replied_on_time' : 'reply_missed';
  return null;
}

@Injectable()
export class FollowUpsService {
  private readonly logger = new Logger(FollowUpsService.name);

  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(AI_SMALL_JOBS_READ_MODEL) private readonly quotes: AiSmallJobsReadModel,
    @Inject(AI_PRACTICES_READ_MODEL) private readonly practices: AiPracticesReadModel,
  ) {}

  async checkBack(now = new Date()): Promise<number> {
    let checked = 0;
    for (const feature of [AI_SMALL_JOBS_FEATURE, AI_STAGE_TARGETS_FEATURE]) {
      // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH per feature; each follow-up is claimed once.
      for (const suggestion of await this.store.dueCheckBacks(feature, now, BATCH)) {
        try {
          if (await this.checkOne(suggestion, now)) checked += 1;
        } catch (error) {
          this.logger.warn(`P.R.I.S.M follow-up skipped for ${suggestion.id}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
    return checked;
  }

  private async checkOne(suggestion: AiSuggestionRecord, now: Date): Promise<boolean> {
    const [action] = suggestion.proposedActions;
    if (!action) return false;
    const answeredAt = action.kind === 'remind_supplier_to_quote'
      ? await this.quotes.findFirstQuoteAt(action.requestId)
      : action.kind === 'tell_client_still_reviewing' ? await this.practices.findInquiryAnsweredAt(action.inquiryId) : null;
    const outcome = followUpOutcome(action, answeredAt);
    return outcome ? this.store.recordCheckBack(suggestion.id, outcome, now) : false;
  }
}
