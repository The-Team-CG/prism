import { Inject, Injectable, Logger } from '@nestjs/common';
import { OpsUserRole } from '@prism/kernel/event-core';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { LIVE_OPS_COMMANDS, type LiveOpsCommands } from '@prism/contexts/live-ops';
import {
  NOTIFICATION_OUTBOX_WRITER,
  AI_ACTION_RUN_STORE,
  eventSectionAction,
  writeNotification,
  type AiActionRunStore,
  type AiSuggestionRecord,
  type NotificationOutboxWriter,
} from '@prism/contexts/platform-ops';
import { EVENT_DAY_INCIDENT_READ_MODEL, type EventDayIncidentReadModel, type LateSupplierBooking } from '@prism/contexts/read-models';
import { formatManilaTime } from './event-day-time';
import { INCIDENT_FEATURE } from './ai-suggestion.service';

export const DECIDE_WITHIN_MS = 15 * 60 * 1000;
export const LATE_LOOKBACK_MS = 6 * 60 * 60 * 1000;
const BATCH = 50;
const ARRIVED_STATUSES = ['arrived', 'set_up_ready', 'done_leaving'];

export const PRISM_ACTOR: ResolvedEventOpsActor = {
  id: 'system:prism-assistant',
  role: OpsUserRole.System,
  name: 'P.R.I.S.M',
  email: 'system@prism.local',
  explicit: true,
  verified: true,
};

export type IncidentFacts = { requestId: string; supplierName: string; category: string; ingressAt: string; eventName: string };

export function incidentFacts(value: unknown): IncidentFacts | null {
  if (!value || typeof value !== 'object') return null;
  const facts = value as Record<string, unknown>;
  const keys = ['requestId', 'supplierName', 'category', 'ingressAt', 'eventName'] as const;
  return keys.every((key) => typeof facts[key] === 'string') ? (facts as IncidentFacts) : null;
}

@Injectable()
export class EventDayIncidentsService {
  private readonly logger = new Logger(EventDayIncidentsService.name);

  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(EVENT_DAY_INCIDENT_READ_MODEL) private readonly reads: EventDayIncidentReadModel,
    @Inject(LIVE_OPS_COMMANDS) private readonly liveOps: LiveOpsCommands,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notifications: NotificationOutboxWriter,
  ) {}

  async proposeForLateSuppliers(now = new Date()): Promise<number> {
    const bookings = await this.reads.findLateSupplierBookings({ lateSince: new Date(now.getTime() - LATE_LOOKBACK_MS), limit: BATCH });
    let proposed = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; each booking gets at most one suggestion through its unique source key.
    for (const booking of bookings) {
      const id = await this.store.createSuggestion({
        sourceKey: `event-day:late-supplier:${booking.requestId}`,
        eventId: booking.eventId,
        featureName: INCIDENT_FEATURE,
        changeType: 'emergency',
        proposedActions: [
          { kind: 'log_urgent_issue', eventId: booking.eventId, requestId: booking.requestId, supplierName: booking.supplierName, category: booking.category },
          { kind: 'ask_to_call_supplier', eventId: booking.eventId, requestId: booking.requestId, supplierName: booking.supplierName },
        ],
        expiresAt: new Date(now.getTime() + DECIDE_WITHIN_MS),
        facts: { requestId: booking.requestId, supplierName: booking.supplierName, category: booking.category, ingressAt: booking.ingressAt.toISOString(), eventName: booking.eventName },
        requestedBy: PRISM_ACTOR.name,
      });
      if (!id) continue;
      proposed += 1;
      await this.alertCoordinators(booking);
    }
    return proposed;
  }

  async checkBack(now = new Date()): Promise<number> {
    const due = await this.store.dueCheckBacks(INCIDENT_FEATURE, now, BATCH);
    let checked = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; each check-back is claimed once.
    for (const suggestion of due) {
      try {
        if (await this.checkBackOne(suggestion, now)) checked += 1;
      } catch (error) {
        this.logger.warn(`Event-day check-back skipped for ${suggestion.id}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return checked;
  }

  async escalateUnanswered(now = new Date()): Promise<number> {
    const expired = await this.store.expireUnanswered(INCIDENT_FEATURE, now, BATCH);
    let escalated = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; each expired suggestion was claimed by expireUnanswered.
    for (const suggestion of expired) {
      const facts = incidentFacts(suggestion.facts);
      if (!facts || !suggestion.eventId) continue;
      try {
        const issue = await this.liveOps.createUrgentIssue(suggestion.eventId, {
          title: `${facts.supplierName} hasn't arrived`,
          description: `${facts.supplierName} (${facts.category}) missed their ingress window. Nobody on site answered P.R.I.S.M in time, so it was raised to PMCM.`,
          severity: 'high',
          affectedArea: facts.category,
        }, PRISM_ACTOR);
        await this.liveOps.escalateUrgentIssue(suggestion.eventId, issue.id, {
          escalationLevel: 'pmcm',
          notes: `No one on site answered the P.R.I.S.M suggestion about ${facts.supplierName} within 15 minutes.`,
        }, PRISM_ACTOR);
        await this.store.recordCheckBack(suggestion.id, 'escalated_unanswered', now);
        escalated += 1;
      } catch (error) {
        this.logger.warn(`Unanswered event-day suggestion ${suggestion.id} was not escalated: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return escalated;
  }

  private async checkBackOne(suggestion: AiSuggestionRecord, now: Date): Promise<boolean> {
    const facts = incidentFacts(suggestion.facts);
    if (!facts || !suggestion.eventId) return this.store.recordCheckBack(suggestion.id, 'escalated', now);
    const booking = await this.reads.findSupplierBookingStatus(facts.requestId);
    const arrived = Boolean(booking && ARRIVED_STATUSES.includes(booking.eventDayStatus));
    const issueId = (await this.store.listRuns(suggestion.id)).find((run) => run.action.kind === 'log_urgent_issue' && run.status === 'done')?.resultRef ?? null;
    if (issueId && arrived) {
      const at = booking?.eventDayStatusAt ? formatManilaTime(booking.eventDayStatusAt) : formatManilaTime(now);
      await this.liveOps.updateUrgentIssue(suggestion.eventId, issueId, { status: 'resolved', resolution: `${facts.supplierName} checked in at ${at}. Closed by P.R.I.S.M.` }, PRISM_ACTOR);
    } else if (issueId) {
      await this.liveOps.escalateUrgentIssue(suggestion.eventId, issueId, {
        escalationLevel: 'pmcm',
        notes: `${facts.supplierName} still hadn't checked in 15 minutes after the team said yes.`,
      }, PRISM_ACTOR);
    }
    return this.store.recordCheckBack(suggestion.id, arrived ? 'arrived' : 'escalated', now);
  }

  private async alertCoordinators(booking: LateSupplierBooking) {
    const contacts = await this.reads.findEventCoordinatorContacts(booking.eventId);
    const message = `${booking.supplierName} hasn't arrived at ${booking.eventName}. They were due at ${formatManilaTime(booking.ingressAt)}. Open P.R.I.S.M to decide what to do.`;
    await Promise.all(contacts.map((contact) => writeNotification(this.notifications, booking.eventId, contact.email, message, 'viber', {
      idempotencyKey: `event-day:late-supplier:${booking.requestId}:${contact.email}`,
      action: eventSectionAction(booking.eventId, 'live_ops'),
    })));
  }
}
