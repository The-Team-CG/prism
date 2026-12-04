import { Inject, Injectable } from '@nestjs/common';
import { AI_ACTION_RUN_STORE, type AiActionRunStore } from '@prism/contexts/platform-ops';
import { AI_PRACTICES_READ_MODEL, type AiPracticesReadModel } from '@prism/contexts/read-models';
import { AI_STAGE_TARGETS_FEATURE, INQUIRY_REPLY_SUGGESTION_KEY_PREFIX, STAGE_TARGET_HOURS, type AiAction } from '@prism/types';
import { PRISM_ACTOR } from './prism-actor';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const OLDEST_INQUIRY_DAYS = 14;
const DECIDE_WITHIN_HOURS = 12;
const BATCH = 30;
const CANDIDATES = 200;
const sourceKeyOf = (inquiryId: string) => `${INQUIRY_REPLY_SUGGESTION_KEY_PREFIX}${inquiryId}`;

@Injectable()
export class StageTargetsService {
  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(AI_PRACTICES_READ_MODEL) private readonly reads: AiPracticesReadModel,
  ) {}

  async suggestInquiryNotes(now = new Date()): Promise<number> {
    const inquiries = await this.reads.findInquiriesAwaitingReply({
      createdBefore: new Date(now.getTime() - STAGE_TARGET_HOURS.inquiry_reply * HOUR_MS),
      createdAfter: new Date(now.getTime() - OLDEST_INQUIRY_DAYS * DAY_MS),
      limit: CANDIDATES,
    });
    const asked = await this.store.findExistingSourceKeys(inquiries.map((inquiry) => sourceKeyOf(inquiry.inquiryId)));
    let suggested = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; the source key holds one note per inquiry.
    for (const inquiry of inquiries.filter((candidate) => !asked.has(sourceKeyOf(candidate.inquiryId))).slice(0, BATCH)) {
      const action: AiAction = {
        kind: 'tell_client_still_reviewing',
        inquiryId: inquiry.inquiryId,
        clientName: inquiry.clientName,
        eventName: inquiry.eventName,
        replyBy: new Date(now.getTime() + DAY_MS).toISOString(),
      };
      const id = await this.store.createSuggestion({
        sourceKey: sourceKeyOf(inquiry.inquiryId),
        eventId: null,
        featureName: AI_STAGE_TARGETS_FEATURE,
        changeType: 'normal',
        proposedActions: [action],
        expiresAt: new Date(now.getTime() + DECIDE_WITHIN_HOURS * HOUR_MS),
        facts: { inquiryId: inquiry.inquiryId, clientName: inquiry.clientName },
        requestedBy: PRISM_ACTOR.name,
      });
      if (id) suggested += 1;
    }
    return suggested;
  }
}
