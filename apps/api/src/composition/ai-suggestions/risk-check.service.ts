import { Inject, Injectable } from '@nestjs/common';
import { AI_ACTION_RUN_STORE, type AiActionRunStore } from '@prism/contexts/platform-ops';
import { AI_PRACTICES_READ_MODEL, type AiPracticesReadModel, type EventRiskFacts } from '@prism/contexts/read-models';
import { AI_RISK_CHECK_FEATURE, RISK_LEVEL_WORDS, riskLevelSchema, type AiAction, type RiskCheckFacts, type RiskLevel } from '@prism/types';
import { PRISM_ACTOR } from './prism-actor';

const DAY_MS = 24 * 60 * 60 * 1000;
const DECIDE_WITHIN_DAYS = 3;
const NEAR_EVENT_DAYS = 14;
const LONG_OVERDUE_DAYS = 14;
const BATCH = 30;
const CANDIDATES = 100;
const sourceKeyOf = (action: { eventId: string; revision: number; level: string }) => `risk-check:${action.eventId}:r${action.revision}:${action.level}`;
const RANK: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2, critical: 3 };

type Signal = { level: RiskLevel; reason: string };

const peso = (amount: number) => `₱${amount.toLocaleString('en-PH')}`;
const daysBetween = (from: Date, to: Date) => Math.floor((to.getTime() - from.getTime()) / DAY_MS);
const higher = (left: RiskLevel, right: RiskLevel) => (RANK[right] > RANK[left] ? right : left);

function complianceSignal(severities: readonly string[]): Signal | null {
  const levels = severities.map((severity) => riskLevelSchema.safeParse(severity).data ?? 'medium');
  const top = levels.reduce<RiskLevel>(higher, 'low');
  if (RANK[top] < RANK.medium) return null;
  const count = levels.filter((level) => level === top).length;
  return { level: top, reason: `${count} open ${RISK_LEVEL_WORDS[top].toLowerCase()} ${count === 1 ? 'risk' : 'risks'} in Rules & compliance` };
}

export function eventRiskSignals(facts: EventRiskFacts, now: Date): Signal[] {
  const nearEvent = daysBetween(now, facts.eventDate) <= NEAR_EVENT_DAYS;
  const withdrawals = facts.unreplacedWithdrawals.map((booking): Signal => ({
    level: nearEvent ? 'high' : 'medium',
    reason: `${booking.supplierName} withdrew from ${booking.category} and no replacement is booked`,
  }));
  const payments = facts.overduePayments.map((payment): Signal => {
    const days = Math.max(1, daysBetween(payment.dueDate, now));
    return { level: days > LONG_OVERDUE_DAYS ? 'high' : 'medium', reason: `${payment.label} (${peso(payment.remaining)}) is ${days} ${days === 1 ? 'day' : 'days'} overdue` };
  });
  const compliance = complianceSignal(facts.openRiskSeverities);
  return [...withdrawals, ...payments, ...(compliance ? [compliance] : [])];
}

type RiskRaise = { action: Extract<AiAction, { kind: 'raise_event_risk' }>; reasons: string[] };

function riskRaise(facts: EventRiskFacts, now: Date): RiskRaise | null {
  const signals = eventRiskSignals(facts, now);
  const level = signals.map((signal) => signal.level).reduce<RiskLevel>(higher, 'low');
  const current = facts.assessment?.level ?? 'low';
  if (RANK[level] <= RANK[current]) return null;
  const reasons = signals.filter((signal) => RANK[signal.level] > RANK[current]).map((signal) => signal.reason);
  return {
    action: {
      kind: 'raise_event_risk',
      eventId: facts.eventId,
      level,
      fromLevel: facts.assessment?.level ?? null,
      revision: facts.assessment?.revision ?? 0,
      note: `${reasons.join('. ')}.`.slice(0, 1000),
    },
    reasons,
  };
}

export function suggestedRaise(facts: EventRiskFacts, now: Date): RiskRaise['action'] | null {
  return riskRaise(facts, now)?.action ?? null;
}

export function riskCheckFacts(facts: EventRiskFacts, raise: RiskRaise): RiskCheckFacts {
  return { eventName: facts.eventName, level: raise.action.level, reasons: raise.reasons.slice(0, 10) };
}

@Injectable()
export class RiskCheckService {
  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(AI_PRACTICES_READ_MODEL) private readonly reads: AiPracticesReadModel,
  ) {}

  async suggestRiskLevels(now = new Date()): Promise<number> {
    const events = await this.reads.findEventRiskFacts({ now, limit: CANDIDATES, pendingFeature: AI_RISK_CHECK_FEATURE });
    const raises = events.flatMap((facts) => {
      const raise = riskRaise(facts, now);
      return raise ? [{ facts, raise, action: raise.action }] : [];
    });
    const asked = await this.store.findExistingSourceKeys(raises.map(({ action }) => sourceKeyOf(action)));
    let suggested = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; the source key holds one suggestion per event, risk revision and level.
    for (const { facts, raise, action } of raises.filter(({ action }) => !asked.has(sourceKeyOf(action))).slice(0, BATCH)) {
      const id = await this.store.createSuggestion({
        sourceKey: sourceKeyOf(action),
        eventId: facts.eventId,
        featureName: AI_RISK_CHECK_FEATURE,
        changeType: 'normal',
        proposedActions: [action],
        expiresAt: new Date(now.getTime() + DECIDE_WITHIN_DAYS * DAY_MS),
        facts: riskCheckFacts(facts, raise),
        requestedBy: PRISM_ACTOR.name,
      });
      if (id) suggested += 1;
    }
    return suggested;
  }
}
