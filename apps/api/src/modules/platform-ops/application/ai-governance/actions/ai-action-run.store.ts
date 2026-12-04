import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, type OpsAiActionRun, type OpsAiApprovalRecord } from '@prisma/client';
import { PrismaService, toPrismaJson } from '@prism/kernel/database';
import {
  aiActionRunStatusSchema,
  aiActionSchema,
  aiChangeTypeSchema,
  aiProposedActionsSchema,
  type AiDeclineReason,
  type AiVerifiedOutcome,
} from '@prism/types';
import type {
  AiActionRunRecord,
  AiActionRunStore,
  AiStepOutcome,
  AiEventSuggestionRow,
  AiSuggestionRecord,
  NewAiSuggestion,
} from '../../../contracts/ai-governance/ai-action-run-store.port';

export const STALE_RUNNING_STEP_MS = 10 * 60 * 1000;
const PENDING = 'pending_human_approval';

type SuggestionRow = Pick<OpsAiApprovalRecord, 'id' | 'eventId' | 'featureName' | 'status' | 'proposedActions' | 'changeType' | 'expiresAt' | 'reviewPayload'>;
const SUGGESTION_SELECT = { id: true, eventId: true, featureName: true, status: true, proposedActions: true, changeType: true, expiresAt: true, reviewPayload: true } as const;

function mapRun(row: OpsAiActionRun): AiActionRunRecord {
  return {
    step: row.step,
    action: aiActionSchema.parse(row.payload),
    status: aiActionRunStatusSchema.parse(row.status),
    error: row.error,
    resultRef: row.resultRef,
    finishedAt: row.finishedAt,
  };
}

function mapSuggestion(row: SuggestionRow): AiSuggestionRecord {
  const actions = aiProposedActionsSchema.safeParse(row.proposedActions);
  if (!actions.success) throw new BadRequestException('This suggestion cannot run because its steps are not valid');
  return {
    id: row.id,
    eventId: row.eventId,
    featureName: row.featureName,
    status: row.status,
    proposedActions: actions.data,
    changeType: row.changeType ? aiChangeTypeSchema.parse(row.changeType) : null,
    expiresAt: row.expiresAt,
    facts: row.reviewPayload,
  };
}

@Injectable()
export class PrismaAiActionRunStore implements AiActionRunStore {
  constructor(private readonly prisma: PrismaService) {}

  async findSuggestion(id: string): Promise<AiSuggestionRecord | null> {
    const row = await this.prisma.opsAiApprovalRecord.findUnique({ where: { id }, select: SUGGESTION_SELECT });
    return row ? mapSuggestion(row) : null;
  }

  async findSuggestionBySource(sourceKey: string): Promise<AiSuggestionRecord | null> {
    const row = await this.prisma.opsAiApprovalRecord.findUnique({ where: { sourceDispatchId: sourceKey }, select: SUGGESTION_SELECT });
    return row ? mapSuggestion(row) : null;
  }

  async findExistingSourceKeys(sourceKeys: readonly string[]): Promise<Set<string>> {
    if (sourceKeys.length === 0) return new Set();
    const rows = await this.prisma.opsAiApprovalRecord.findMany({ where: { sourceDispatchId: { in: [...sourceKeys] } }, select: { sourceDispatchId: true }, take: sourceKeys.length });
    return new Set(rows.flatMap((row) => (row.sourceDispatchId ? [row.sourceDispatchId] : [])));
  }

  async createSuggestion(input: NewAiSuggestion): Promise<string | null> {
    const id = `aisug_${randomUUID()}`;
    const auditId = `aia_${randomUUID()}`;
    const proposedActions = aiProposedActionsSchema.parse(input.proposedActions);
    try {
      await this.prisma.$transaction([
        this.prisma.opsAiAuditLog.create({ data: {
          id: auditId,
          eventId: input.eventId,
          featureName: input.featureName,
          modelVersion: 'rules',
          dataCategories: toPrismaJson([]),
          sanitizedPayload: toPrismaJson({ sourceKey: input.sourceKey }),
          zdrConfirmed: true,
          humanApprovalRequired: true,
          status: PENDING,
        } }),
        this.prisma.opsAiApprovalRecord.create({ data: {
          id,
          aiAuditLogId: auditId,
          eventId: input.eventId,
          featureName: input.featureName,
          requestedBy: input.requestedBy,
          status: PENDING,
          sourceDispatchId: input.sourceKey,
          reviewPayload: toPrismaJson(input.facts),
          proposedActions: toPrismaJson(proposedActions),
          changeType: input.changeType,
          expiresAt: input.expiresAt,
        } }),
      ]);
      return id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null;
      throw error;
    }
  }

  async recordDecision(id: string, decision: 'approved' | 'rejected', decidedBy: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.opsAiApprovalRecord.updateMany({
        where: { id, status: PENDING },
        data: { status: decision, humanApproved: decision === 'approved', approvedBy: decidedBy, approvedAt: new Date() },
      });
      if (claimed.count !== 1) return false;
      const record = await tx.opsAiApprovalRecord.findUniqueOrThrow({ where: { id }, select: { aiAuditLogId: true } });
      await tx.opsAiAuditLog.updateMany({ where: { id: record.aiAuditLogId, status: PENDING }, data: { status: decision, humanApproved: decision === 'approved' } });
      return true;
    });
  }

  async startRuns(suggestion: AiSuggestionRecord, skippedSteps: readonly number[], actor: string): Promise<AiActionRunRecord[]> {
    const skipped = new Set(skippedSteps);
    await this.prisma.$transaction([
      this.prisma.opsAiApprovalRecord.update({ where: { id: suggestion.id }, data: { skippedSteps: [...skipped].sort((a, b) => a - b) } }),
      this.prisma.opsAiActionRun.createMany({
        skipDuplicates: true,
        data: suggestion.proposedActions.map((action, step) => ({
          id: `airun_${randomUUID()}`,
          approvalRecordId: suggestion.id,
          step,
          kind: action.kind,
          payload: toPrismaJson(action),
          status: skipped.has(step) ? 'skipped' : 'pending',
          actor,
        })),
      }),
    ]);
    return this.listRuns(suggestion.id);
  }

  async claimStep(suggestionId: string, step: number): Promise<boolean> {
    const now = new Date();
    const claimed = await this.prisma.opsAiActionRun.updateMany({
      where: {
        approvalRecordId: suggestionId,
        step,
        OR: [
          { status: { in: ['pending', 'failed'] } },
          { status: 'running', startedAt: { lt: new Date(now.getTime() - STALE_RUNNING_STEP_MS) } },
        ],
      },
      data: { status: 'running', startedAt: now, error: null },
    });
    return claimed.count === 1;
  }

  async finishStep(suggestionId: string, step: number, outcome: AiStepOutcome): Promise<void> {
    await this.prisma.opsAiActionRun.updateMany({
      where: { approvalRecordId: suggestionId, step, status: 'running' },
      data: outcome.status === 'done'
        ? { status: 'done', error: null, resultRef: outcome.resultRef, finishedAt: new Date() }
        : { status: 'failed', error: outcome.error, finishedAt: new Date() },
    });
  }

  async listRuns(suggestionId: string): Promise<AiActionRunRecord[]> {
    const rows = await this.prisma.opsAiActionRun.findMany({ where: { approvalRecordId: suggestionId }, orderBy: { step: 'asc' }, take: 10 });
    return rows.map(mapRun);
  }

  async recordDecline(suggestionId: string, reason: AiDeclineReason | undefined, note: string | undefined): Promise<void> {
    await this.prisma.opsAiApprovalRecord.update({
      where: { id: suggestionId },
      data: { declineReason: reason ?? null, declineNote: note?.trim() || null },
    });
  }

  async scheduleCheckBack(suggestionId: string, at: Date): Promise<void> {
    await this.prisma.opsAiApprovalRecord.updateMany({ where: { id: suggestionId, verifiedOutcome: null }, data: { verifyAt: at } });
  }

  async dueCheckBacks(featureName: string, now: Date, limit: number): Promise<AiSuggestionRecord[]> {
    const rows = await this.prisma.opsAiApprovalRecord.findMany({
      where: { featureName, status: 'approved', verifiedOutcome: null, verifyAt: { lte: now } },
      select: SUGGESTION_SELECT,
      orderBy: [{ verifyAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map(mapSuggestion);
  }

  async recordCheckBack(suggestionId: string, outcome: AiVerifiedOutcome, at: Date): Promise<boolean> {
    const claimed = await this.prisma.opsAiApprovalRecord.updateMany({
      where: { id: suggestionId, verifiedOutcome: null },
      data: { verifiedOutcome: outcome, verifiedAt: at },
    });
    return claimed.count === 1;
  }

  async expireUnanswered(featureName: string, now: Date, limit: number): Promise<AiSuggestionRecord[]> {
    const rows = await this.prisma.opsAiApprovalRecord.findMany({
      where: { featureName, status: PENDING, expiresAt: { lte: now } },
      select: SUGGESTION_SELECT,
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    const expired: AiSuggestionRecord[] = [];
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: capped by the take above; each suggestion is claimed on its own so a concurrent decision wins.
    for (const row of rows) {
      const claimed = await this.prisma.opsAiApprovalRecord.updateMany({ where: { id: row.id, status: PENDING }, data: { status: 'expired' } });
      if (claimed.count === 1) expired.push(mapSuggestion({ ...row, status: 'expired' }));
    }
    return expired;
  }

  async listEventSuggestions(eventId: string, featureName: string, since: Date, limit: number): Promise<AiEventSuggestionRow[]> {
    const rows = await this.prisma.opsAiApprovalRecord.findMany({
      where: { eventId, featureName, requestedAt: { gte: since } },
      select: { ...SUGGESTION_SELECT, requestedAt: true, approvedBy: true, approvedAt: true, verifyAt: true, verifiedOutcome: true, verifiedAt: true },
      orderBy: [{ requestedAt: 'desc' }, { id: 'asc' }],
      take: limit,
    });
    if (rows.length === 0) return [];
    const runs = await this.prisma.opsAiActionRun.findMany({ where: { approvalRecordId: { in: rows.map((row) => row.id) } }, orderBy: [{ step: 'asc' }] });
    return rows.map((row) => ({
      ...mapSuggestion(row),
      requestedAt: row.requestedAt,
      decidedBy: row.approvedBy,
      decidedAt: row.approvedAt,
      verifyAt: row.verifyAt,
      verifiedOutcome: row.verifiedOutcome,
      verifiedAt: row.verifiedAt,
      runs: runs.filter((run) => run.approvalRecordId === row.id).map(mapRun),
    }));
  }

  countRunsSince(kind: string, actor: string, since: Date): Promise<number> {
    return this.prisma.opsAiActionRun.count({ where: { kind, actor, createdAt: { gte: since }, status: { in: ['running', 'done'] } } });
  }
}
