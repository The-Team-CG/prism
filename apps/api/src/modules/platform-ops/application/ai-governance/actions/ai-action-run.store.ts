import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import type { OpsAiActionRun } from '@prisma/client';
import { PrismaService, toPrismaJson } from '@prism/kernel/database';
import { aiActionRunStatusSchema, aiActionSchema, aiChangeTypeSchema, aiProposedActionsSchema, type AiDeclineReason } from '@prism/types';
import type {
  AiActionRunRecord,
  AiActionRunStore,
  AiStepOutcome,
  AiSuggestionRecord,
} from '../../../contracts/ai-governance/ai-action-run-store.port';

export const STALE_RUNNING_STEP_MS = 10 * 60 * 1000;

function mapRun(row: OpsAiActionRun): AiActionRunRecord {
  return {
    step: row.step,
    action: aiActionSchema.parse(row.payload),
    status: aiActionRunStatusSchema.parse(row.status),
    error: row.error,
    finishedAt: row.finishedAt,
  };
}

@Injectable()
export class PrismaAiActionRunStore implements AiActionRunStore {
  constructor(private readonly prisma: PrismaService) {}

  async findSuggestion(id: string): Promise<AiSuggestionRecord | null> {
    const row = await this.prisma.opsAiApprovalRecord.findUnique({
      where: { id },
      select: { id: true, eventId: true, featureName: true, status: true, proposedActions: true, changeType: true, expiresAt: true },
    });
    if (!row) return null;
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
    };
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
      data: { status: outcome.status, error: outcome.status === 'failed' ? outcome.error : null, finishedAt: new Date() },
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
}
