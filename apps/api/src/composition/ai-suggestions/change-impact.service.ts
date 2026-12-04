import { Inject, Injectable } from '@nestjs/common';
import { AI_ACTION_RUN_STORE, type AiActionRunStore } from '@prism/contexts/platform-ops';
import { AI_PRACTICES_READ_MODEL, type AiPracticesReadModel, type ChangeRequestAwaitingReview } from '@prism/contexts/read-models';
import { AI_CHANGE_IMPACT_FEATURE, likelyScopeChangeImpact, scopeChangeImpactWords, type AiAction, type ChangeImpactFacts } from '@prism/types';
import { PRISM_ACTOR } from './prism-actor';

const DAY_MS = 24 * 60 * 60 * 1000;
const DECIDE_WITHIN_DAYS = 3;
const BATCH = 30;
const CANDIDATES = 100;
const sourceKeyOf = (requestId: string) => `change-impact:${requestId}`;
const NAMED_SUPPLIERS = 5;
const NAMED_PAYMENTS = 3;

const peso = (amount: number) => `₱${amount.toLocaleString('en-PH')}`;
const day = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });

function supplierLines(request: ChangeRequestAwaitingReview): string[] {
  const suppliers = request.bookedSuppliers.slice(0, NAMED_SUPPLIERS).map((supplier) => `${supplier.supplierName} (${supplier.category})`);
  return suppliers.length ? [`Booked suppliers to check: ${suppliers.join(', ')}.`] : [];
}

function billingLines(request: ChangeRequestAwaitingReview): string[] {
  const payments = request.unpaidPayments.slice(0, NAMED_PAYMENTS).map((payment) => `${payment.label} ${peso(payment.remaining)} due ${day(payment.dueDate)}`);
  return [...(payments.length ? [`Unpaid: ${payments.join('; ')}.`] : []), 'If the price changes, it will need an addendum.'];
}

export function changeImpactNote(request: ChangeRequestAwaitingReview): string {
  const impacts = likelyScopeChangeImpact(request.category);
  const areas = scopeChangeImpactWords(impacts);
  const lines = [
    areas === 'nothing' ? "P.R.I.S.M can't tell what this change affects; please judge it." : `This kind of change usually affects ${areas}.`,
    ...(impacts.supplier ? supplierLines(request) : []),
    ...(impacts.billing ? billingLines(request) : []),
    ...(request.frozen ? ['The event is frozen, so approving it needs a freeze exception.'] : []),
  ];
  return lines.join(' ').slice(0, 1000);
}

export function changeImpactFacts(request: ChangeRequestAwaitingReview): ChangeImpactFacts {
  return {
    requestId: request.requestId,
    category: request.category,
    suppliers: request.bookedSuppliers.slice(0, 20).map((supplier) => ({ name: supplier.supplierName, category: supplier.category })),
    unpaid: request.unpaidPayments.slice(0, 10).map((payment) => ({ label: payment.label, remaining: payment.remaining, dueAt: payment.dueDate.toISOString() })),
    frozen: request.frozen,
  };
}

@Injectable()
export class ChangeImpactService {
  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(AI_PRACTICES_READ_MODEL) private readonly reads: AiPracticesReadModel,
  ) {}

  async suggestChangeReviews(now = new Date()): Promise<number> {
    const requests = await this.reads.findChangeRequestsAwaitingReview({ limit: CANDIDATES });
    const asked = await this.store.findExistingSourceKeys(requests.map((request) => sourceKeyOf(request.requestId)));
    let suggested = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; the source key holds one suggestion per change request.
    for (const request of requests.filter((candidate) => !asked.has(sourceKeyOf(candidate.requestId))).slice(0, BATCH)) {
      const action: AiAction = {
        kind: 'start_change_review',
        eventId: request.eventId,
        requestId: request.requestId,
        title: request.title.slice(0, 200),
        impacts: likelyScopeChangeImpact(request.category),
        note: changeImpactNote(request),
      };
      const id = await this.store.createSuggestion({
        sourceKey: sourceKeyOf(request.requestId),
        eventId: request.eventId,
        featureName: AI_CHANGE_IMPACT_FEATURE,
        changeType: 'normal',
        proposedActions: [action],
        expiresAt: new Date(now.getTime() + DECIDE_WITHIN_DAYS * DAY_MS),
        facts: changeImpactFacts(request),
        requestedBy: PRISM_ACTOR.name,
      });
      if (id) suggested += 1;
    }
    return suggested;
  }
}
