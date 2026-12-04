import { Inject, Injectable } from '@nestjs/common';
import { AI_ACTION_RUN_STORE, type AiActionRunStore } from '@prism/contexts/platform-ops';
import { AI_PRACTICES_READ_MODEL, type AiPracticesReadModel, type RepeatSupplierProblem } from '@prism/contexts/read-models';
import {
  AI_REPEAT_PROBLEMS_FEATURE,
  SUPPLIER_PROBLEM_THRESHOLD,
  SUPPLIER_PROBLEM_WINDOW_DAYS,
  supplierProblemSummary,
  type AiAction,
  type SupplierProblemFacts,
} from '@prism/types';
import { PRISM_ACTOR } from './prism-actor';

const DAY_MS = 24 * 60 * 60 * 1000;
const DECIDE_WITHIN_DAYS = 7;
const BATCH = 20;
const CANDIDATES = 100;
const sourceKeyOf = (problem: { supplierId: string; latestNoteId: string }) => `repeat-problem:supplier:${problem.supplierId}:${problem.latestNoteId}`;

export function supplierProblemFacts(problem: RepeatSupplierProblem): SupplierProblemFacts {
  return {
    supplierId: problem.supplierId,
    supplierName: problem.supplierName,
    category: problem.category,
    incidents: problem.incidents.slice(0, 10).map((incident) => ({ kind: incident.kind, eventName: incident.eventName, at: incident.at })),
  };
}

@Injectable()
export class RepeatProblemsService {
  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(AI_PRACTICES_READ_MODEL) private readonly reads: AiPracticesReadModel,
  ) {}

  async suggestSupplierProblems(now = new Date()): Promise<number> {
    const problems = await this.reads.findRepeatSupplierProblems({
      since: new Date(now.getTime() - SUPPLIER_PROBLEM_WINDOW_DAYS * DAY_MS),
      now,
      threshold: SUPPLIER_PROBLEM_THRESHOLD,
      limit: CANDIDATES,
      pendingFeature: AI_REPEAT_PROBLEMS_FEATURE,
    });
    const asked = await this.store.findExistingSourceKeys(problems.map(sourceKeyOf));
    let suggested = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by BATCH; the source key holds one suggestion per supplier's latest problem.
    for (const problem of problems.filter((candidate) => !asked.has(sourceKeyOf(candidate))).slice(0, BATCH)) {
      const action: AiAction = {
        kind: 'record_supplier_problem',
        supplierId: problem.supplierId,
        supplierName: problem.supplierName,
        problemKey: problem.latestNoteId,
        summary: supplierProblemSummary(problem),
      };
      const id = await this.store.createSuggestion({
        sourceKey: sourceKeyOf(problem),
        eventId: null,
        featureName: AI_REPEAT_PROBLEMS_FEATURE,
        changeType: 'normal',
        proposedActions: [action],
        expiresAt: new Date(now.getTime() + DECIDE_WITHIN_DAYS * DAY_MS),
        facts: supplierProblemFacts(problem),
        requestedBy: PRISM_ACTOR.name,
      });
      if (id) suggested += 1;
    }
    return suggested;
  }
}
