import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { PRISM_PORTAL_URLS, type PrismPortalUrls } from '@prism/kernel/shared';
import { COMMERCIAL_WORKFLOW_COMMANDS, SUPPLIER_COMMANDS, quoteReminderNotice, supplierPortalRequestLink, type CommercialWorkflowCommands, type SupplierCommands } from '@prism/contexts/commercial';
import { LIVE_OPS_COMMANDS, type LiveOpsCommands } from '@prism/contexts/live-ops';
import { EVENT_RISK_COMMANDS, SCOPE_CHANGE_COMMANDS, type EventRiskCommands, type ScopeChangeCommands } from '@prism/contexts/event-lifecycle';
import { NOTIFICATION_OUTBOX_WRITER, writeNotification, type NotificationOutboxWriter } from '@prism/contexts/platform-ops';
import { AI_PRACTICES_READ_MODEL, AI_SMALL_JOBS_READ_MODEL, type AiPracticesReadModel, type AiSmallJobsReadModel } from '@prism/contexts/read-models';
import { formatManilaDateTime } from './event-day-time';
import { inquiryStillReviewingText, type AiAction } from '@prism/types';

export const CALL_SUPPLIER_WITHIN_MS = 15 * 60 * 1000;

@Injectable()
export class AiActionSteps {
  constructor(
    @Inject(COMMERCIAL_WORKFLOW_COMMANDS) private readonly commercial: CommercialWorkflowCommands,
    @Inject(SUPPLIER_COMMANDS) private readonly suppliers: SupplierCommands,
    @Inject(LIVE_OPS_COMMANDS) private readonly liveOps: LiveOpsCommands,
    @Inject(EVENT_RISK_COMMANDS) private readonly risk: EventRiskCommands,
    @Inject(SCOPE_CHANGE_COMMANDS) private readonly scopeChanges: ScopeChangeCommands,
    @Inject(AI_SMALL_JOBS_READ_MODEL) private readonly smallJobs: AiSmallJobsReadModel,
    @Inject(AI_PRACTICES_READ_MODEL) private readonly practices: AiPracticesReadModel,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notifications: NotificationOutboxWriter,
    @Inject(PRISM_PORTAL_URLS) private readonly portals: PrismPortalUrls,
  ) {}

  async run(action: AiAction, actor: ResolvedEventOpsActor, now = new Date()): Promise<string | null> {
    switch (action.kind) {
      case 'request_supplier_quote': {
        const [request] = await this.commercial.requestSupplierQuotes(action.eventId, { categoryId: action.categoryId, supplierIds: [action.supplierId] }, actor);
        return request?.id ?? null;
      }
      case 'log_urgent_issue': {
        const issue = await this.liveOps.createUrgentIssue(action.eventId, {
          title: `${action.supplierName} hasn't arrived`,
          description: `${action.supplierName} (${action.category}) missed their ingress window and hasn't checked in. Logged from a P.R.I.S.M suggestion.`,
          severity: 'high',
          affectedArea: action.category,
        }, actor);
        return issue.id;
      }
      case 'ask_to_call_supplier': {
        const task = await this.liveOps.createEventDayTask(action.eventId, {
          title: `Call ${action.supplierName} now`,
          priority: 'high',
          notes: `${action.supplierName} missed their ingress window. Ask when they will arrive and update the live desk.`,
          dueAt: new Date(now.getTime() + CALL_SUPPLIER_WITHIN_MS).toISOString(),
        }, actor);
        return task.id;
      }
      case 'remind_supplier_to_quote':
        return this.remindSupplier(action);
      case 'record_supplier_problem': {
        await this.suppliers.recordSupplierProblem(action.supplierId, { problemKey: action.problemKey, summary: action.summary }, actor);
        return null;
      }
      case 'tell_client_still_reviewing':
        return this.tellClientStillReviewing(action);
      case 'start_change_review': {
        const request = await this.scopeChanges.startReviewWithLikelyImpact(action.eventId, action.requestId, action.impacts, actor);
        return request.id;
      }
      case 'raise_event_risk': {
        await this.risk.raiseLevel(action.eventId, { level: action.level, note: `Raised from a P.R.I.S.M suggestion: ${action.note}`, expectedRevision: action.revision }, actor);
        return null;
      }
    }
  }

  private async remindSupplier(action: Extract<AiAction, { kind: 'remind_supplier_to_quote' }>): Promise<null> {
    const email = await this.smallJobs.findQuoteRequestSupplierEmail(action.requestId);
    if (!email) throw new BadRequestException(`${action.supplierName} has no email on file`);
    const message = quoteReminderNotice({ category: action.category, due: formatManilaDateTime(new Date(action.dueAt)), link: supplierPortalRequestLink(this.portals.supplier, action.requestId) });
    await Promise.all((['email', 'viber'] as const).map((channel) => writeNotification(this.notifications, action.eventId, email, message, channel, {
      idempotencyKey: `quote-reminder:${action.requestId}:${channel}`,
    })));
    return null;
  }

  private async tellClientStillReviewing(action: Extract<AiAction, { kind: 'tell_client_still_reviewing' }>): Promise<null> {
    const email = await this.practices.findNewInquiryEmail(action.inquiryId);
    if (!email) throw new BadRequestException(`PMCM has already replied to ${action.clientName}`);
    await writeNotification(this.notifications, undefined, email, inquiryStillReviewingText(action.eventName, action.replyBy), 'email', {
      idempotencyKey: `inquiry-still-reviewing:${action.inquiryId}`,
    });
    return null;
  }
}
