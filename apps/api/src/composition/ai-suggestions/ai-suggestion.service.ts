import { BadRequestException, ConflictException, HttpException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AUDIT_WRITER, EventAccessPolicyService, writeAudit, type AuditWriter, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { AuditCategory, type OpsUserRole as OpsUserRoleValue } from '@prism/kernel/event-core';
import { SUPPLIER_COMMANDS, type SupplierCommands } from '@prism/contexts/commercial';
import { LIVE_OPS_COMMANDS, type LiveOpsCommands } from '@prism/contexts/live-ops';
import {
  AI_ACTION_RUN_STORE,
  type AiActionRunRecord,
  type AiActionRunStore,
  type AiEventSuggestionRow,
  type AiSuggestionRecord,
} from '@prism/contexts/platform-ops';
import {
  AI_ACTION_CATALOG,
  AI_EVENT_DAY_FEATURE,
  AI_REPEAT_PROBLEMS_FEATURE,
  AI_RISK_CHECK_FEATURE,
  AI_CHANGE_IMPACT_FEATURE,
  AI_STAGE_TARGETS_FEATURE,
  AI_SMALL_JOBS_FEATURE,
  AI_EVENT_DAY_OUTCOMES,
  aiActionLabel,
  aiEventDayWords,
  lateSupplierContact,
  type ApproveAiSuggestionInput,
  type DeclineAiSuggestionInput,
  type PrismAiEventSuggestion,
  type PrismAiSuggestionDecision,
} from '@prism/types';
import { AiActionSteps } from './ai-action-steps';
import { followUpAt } from './follow-ups.service';
import { PRISM_ACTOR } from './prism-actor';

const PENDING = 'pending_human_approval';
export const INCIDENT_FEATURE = AI_EVENT_DAY_FEATURE;
export const CHECK_BACK_AFTER_MS = 15 * 60 * 1000;
const EVENT_SUGGESTION_WINDOW_MS = 24 * 60 * 60 * 1000;
const EVENT_SUGGESTION_LIMIT = 20;
const EVENT_SUGGESTION_STATUS: Record<string, PrismAiEventSuggestion['status']> = {
  pending_human_approval: 'pending', approved: 'approved', rejected: 'rejected', expired: 'expired',
};

function runView(run: AiActionRunRecord) {
  return { step: run.step, kind: run.action.kind, label: aiActionLabel(run.action), status: run.status, error: run.error, finishedAt: run.finishedAt?.toISOString() ?? null };
}

function toEventSuggestion(row: AiEventSuggestionRow): PrismAiEventSuggestion {
  const outcome = AI_EVENT_DAY_OUTCOMES.find((value) => value === row.verifiedOutcome) ?? null;
  return {
    id: row.id,
    ...aiEventDayWords(row.facts),
    status: EVENT_SUGGESTION_STATUS[row.status] ?? 'expired',
    createdAt: row.requestedAt.toISOString(),
    decideBy: row.expiresAt?.toISOString() ?? null,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    checkBackAt: row.verifyAt?.toISOString() ?? null,
    outcome,
    checkedAt: row.verifiedAt?.toISOString() ?? null,
    steps: row.proposedActions.map((action, step) => ({ step, label: aiActionLabel(action) })),
    runs: row.runs.map(runView),
    supplier: lateSupplierContact(row.facts),
  };
}
function withChangeImpacts(suggestion: AiSuggestionRecord, impacts: ApproveAiSuggestionInput['changeImpacts']): AiSuggestionRecord {
  if (!impacts) return suggestion;
  return { ...suggestion, proposedActions: suggestion.proposedActions.map((action) => (action.kind === 'start_change_review' ? { ...action, impacts } : action)) };
}

const STEP_FAILED_MESSAGE = 'This step could not run. Try again, or do it by hand.';

type ReviewedFeature = {
  approve(id: string, actor: ResolvedEventOpsActor): Promise<unknown>;
  decline(id: string, actor: ResolvedEventOpsActor): Promise<unknown>;
};

@Injectable()
export class AiSuggestionService {
  private readonly features: Record<string, ReviewedFeature>;

  constructor(
    @Inject(AI_ACTION_RUN_STORE) private readonly store: AiActionRunStore,
    @Inject(SUPPLIER_COMMANDS) supplierCommands: SupplierCommands,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    private readonly access: EventAccessPolicyService,
    private readonly steps: AiActionSteps,
    @Inject(LIVE_OPS_COMMANDS) private readonly liveOps: LiveOpsCommands,
  ) {
    const decideHere = (decision: 'approved' | 'rejected') => async (id: string, actor: ResolvedEventOpsActor) => {
      if (!(await this.store.recordDecision(id, decision, actor.name))) throw new ConflictException('This suggestion was already decided');
    };
    this.features = {
      PARE: {
        approve: (id, actor) => supplierCommands.pareApprove(id, actor.name),
        decline: (id, actor) => supplierCommands.pareReject(id, actor.name),
      },
      [INCIDENT_FEATURE]: { approve: decideHere('approved'), decline: decideHere('rejected') },
      [AI_SMALL_JOBS_FEATURE]: { approve: decideHere('approved'), decline: decideHere('rejected') },
      [AI_REPEAT_PROBLEMS_FEATURE]: { approve: decideHere('approved'), decline: decideHere('rejected') },
      [AI_RISK_CHECK_FEATURE]: { approve: decideHere('approved'), decline: decideHere('rejected') },
      [AI_STAGE_TARGETS_FEATURE]: { approve: decideHere('approved'), decline: decideHere('rejected') },
      [AI_CHANGE_IMPACT_FEATURE]: { approve: decideHere('approved'), decline: decideHere('rejected') },
    };
  }

  async approve(id: string, input: ApproveAiSuggestionInput, actor: ResolvedEventOpsActor): Promise<PrismAiSuggestionDecision> {
    const suggestion = await this.requirePending(id);
    const skipped = [...new Set(input.skippedSteps ?? [])];
    if (skipped.some((step) => step >= suggestion.proposedActions.length)) throw new BadRequestException('A skipped step is not part of this suggestion');
    if (suggestion.expiresAt && suggestion.expiresAt.getTime() <= Date.now()) throw new BadRequestException('This suggestion has expired');
    await this.requireOwners(suggestion, actor, suggestion.proposedActions.filter((_, step) => !skipped.includes(step)));
    if (input.changeImpacts && !suggestion.proposedActions.some((action) => action.kind === 'start_change_review')) {
      throw new BadRequestException('Only a change review takes its affected areas');
    }
    await this.feature(suggestion).approve(id, actor);
    await this.store.startRuns(withChangeImpacts(suggestion, input.changeImpacts), skipped, actor.name);
    const decision = await this.runPendingSteps(suggestion, actor);
    if (suggestion.featureName === INCIDENT_FEATURE) await this.store.scheduleCheckBack(id, new Date(Date.now() + CHECK_BACK_AFTER_MS));
    else await this.scheduleFollowUp(suggestion, decision);
    return decision;
  }

  async eventSuggestions(eventId: string, actor: ResolvedEventOpsActor, now = new Date()): Promise<{ items: PrismAiEventSuggestion[] }> {
    await this.access.requireActorRole(actor, ['pmcm-admin', 'coordinator'], 'P.R.I.S.M suggestions', eventId);
    if (actor.role === 'coordinator') await this.liveOps.requireEventDayParticipant(eventId, actor);
    const rows = await this.store.listEventSuggestions(eventId, INCIDENT_FEATURE, new Date(now.getTime() - EVENT_SUGGESTION_WINDOW_MS), EVENT_SUGGESTION_LIMIT);
    return { items: rows.map((row) => toEventSuggestion(row)) };
  }

  async runOnItsOwn(id: string): Promise<PrismAiSuggestionDecision | null> {
    const suggestion = await this.requirePending(id);
    if (!(await this.store.recordDecision(id, 'approved', PRISM_ACTOR.name))) return null;
    await this.store.startRuns(suggestion, [], PRISM_ACTOR.name);
    const decision = await this.runPendingSteps(suggestion, PRISM_ACTOR);
    await this.scheduleFollowUp(suggestion, decision);
    return decision;
  }

  async decline(id: string, input: DeclineAiSuggestionInput, actor: ResolvedEventOpsActor): Promise<PrismAiSuggestionDecision> {
    const suggestion = await this.requirePending(id);
    await this.requireOwners(suggestion, actor, suggestion.proposedActions);
    await this.feature(suggestion).decline(id, actor);
    await this.store.recordDecline(id, input.reason, input.note);
    return { id, status: 'rejected', runs: [] };
  }

  async retryStep(id: string, step: number, actor: ResolvedEventOpsActor): Promise<PrismAiSuggestionDecision> {
    const suggestion = await this.requireSuggestion(id);
    if (suggestion.status !== 'approved') throw new BadRequestException('Only an approved suggestion has steps to retry');
    const run = (await this.store.listRuns(id)).find((item) => item.step === step);
    if (!run || run.status !== 'failed') throw new BadRequestException('Only a failed step can be retried');
    await this.requireOwners(suggestion, actor, [run.action]);
    const decision = await this.runPendingSteps(suggestion, actor);
    if (suggestion.featureName !== INCIDENT_FEATURE) await this.scheduleFollowUp(suggestion, decision);
    return decision;
  }

  private async scheduleFollowUp(suggestion: AiSuggestionRecord, decision: PrismAiSuggestionDecision) {
    const at = followUpAt(suggestion.featureName, suggestion.proposedActions);
    if (at && decision.runs.every((run) => run.status === 'done' || run.status === 'skipped')) await this.store.scheduleCheckBack(suggestion.id, at);
  }

  private async runPendingSteps(suggestion: AiSuggestionRecord, actor: ResolvedEventOpsActor): Promise<PrismAiSuggestionDecision> {
    for (const run of await this.store.listRuns(suggestion.id)) {
      if (run.status === 'done' || run.status === 'skipped') continue;
      if (!(await this.store.claimStep(suggestion.id, run.step))) break;
      const outcome = await this.runStep(run, actor);
      await this.store.finishStep(suggestion.id, run.step, outcome);
      await this.auditStep(suggestion, run, actor, outcome.status);
      if (outcome.status === 'failed') break;
    }
    return this.decision(suggestion.id);
  }

  private async runStep(run: AiActionRunRecord, actor: ResolvedEventOpsActor) {
    try {
      return { status: 'done' as const, resultRef: await this.steps.run(run.action, actor) };
    } catch (error) {
      return { status: 'failed' as const, error: error instanceof HttpException ? error.message : STEP_FAILED_MESSAGE };
    }
  }

  private async decision(id: string): Promise<PrismAiSuggestionDecision> {
    const runs = await this.store.listRuns(id);
    return {
      id,
      status: 'approved',
      runs: runs.map(runView),
    };
  }

  private async auditStep(suggestion: AiSuggestionRecord, run: AiActionRunRecord, actor: ResolvedEventOpsActor, outcome: 'done' | 'failed') {
    const label = aiActionLabel(run.action);
    await writeAudit(this.auditWriter, suggestion.eventId ?? undefined, actor.name,
      outcome === 'failed' ? `P.R.I.S.M step failed: ${label}` : actor.id === PRISM_ACTOR.id ? `P.R.I.S.M did on its own: ${label}` : `P.R.I.S.M, approved by ${actor.name}: ${label}`, {
        actorRole: actor.role,
        actorEmail: actor.email,
        actionType: 'ai_action',
        category: AuditCategory.Suppliers,
        affectedType: 'ai_suggestion',
        affectedId: suggestion.id,
        affectedLabel: label,
        metadata: { approvalRecordId: suggestion.id, step: run.step, kind: run.action.kind, changeType: suggestion.changeType, approvedBy: actor.name, outcome },
      });
  }

  private async requireSuggestion(id: string): Promise<AiSuggestionRecord> {
    const suggestion = await this.store.findSuggestion(id);
    if (!suggestion) throw new NotFoundException('Suggestion not found');
    return suggestion;
  }

  private async requirePending(id: string): Promise<AiSuggestionRecord> {
    const suggestion = await this.requireSuggestion(id);
    if (suggestion.status !== PENDING) throw new ConflictException('This suggestion was already decided');
    return suggestion;
  }

  private feature(suggestion: AiSuggestionRecord): ReviewedFeature {
    const feature = this.features[suggestion.featureName];
    if (!feature) throw new BadRequestException('This suggestion cannot be decided here');
    return feature;
  }

  private async requireOwners(suggestion: AiSuggestionRecord, actor: ResolvedEventOpsActor, actions: AiSuggestionRecord['proposedActions']) {
    const owners = new Set<OpsUserRoleValue>(actions.map((action) => AI_ACTION_CATALOG[action.kind].ownerRole));
    if (owners.size === 0) owners.add('pmcm-admin');
    for (const owner of owners) {
      await this.access.requireActorRole(actor, [...new Set<OpsUserRoleValue>(['pmcm-admin', owner])], 'P.R.I.S.M suggestion', suggestion.eventId ?? undefined);
    }
    if (actor.role === 'coordinator' && suggestion.eventId) await this.liveOps.requireEventDayParticipant(suggestion.eventId, actor);
  }
}
