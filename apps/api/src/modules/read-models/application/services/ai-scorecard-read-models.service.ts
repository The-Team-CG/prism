import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import { eventCategoryOf, type AiScorecardQuery, type PrismAiScorecard } from '@prism/types';
import { buildAiScorecard, currentManilaMonth, manilaMonthRange, settledStatus } from './ai-scorecard';

const MAX_ROWS = 5000;

@Injectable()
export class AiScorecardReadModelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: EventAccessPolicyService,
  ) {}

  async scorecard(query: AiScorecardQuery, actor: ResolvedEventOpsActor, now = new Date()): Promise<PrismAiScorecard> {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin], 'P.R.I.S.M assistant report');
    const month = query.month ?? currentManilaMonth(now);
    const { start, end } = manilaMonthRange(month);
    const category = query.category ?? null;
    const [suggestions, issues] = await Promise.all([
      this.prisma.opsAiApprovalRecord.findMany({
        where: { requestedAt: { gte: start, lt: end }, NOT: { proposedActions: { equals: [] } } },
        select: {
          id: true, eventId: true, featureName: true, status: true, approvedBy: true, approvedAt: true, requestedAt: true,
          declineReason: true, skippedSteps: true, verifiedOutcome: true, verifiedAt: true, expiresAt: true,
        },
        take: MAX_ROWS,
      }),
      this.prisma.opsUrgentIssue.findMany({
        where: { createdAt: { gte: start, lt: end } },
        select: { eventId: true, resolvedAt: true, slaDueAt: true },
        take: MAX_ROWS,
      }),
    ]);
    const inCategory = await this.eventsInCategory(category, [...suggestions.map((row) => row.eventId), ...issues.map((row) => row.eventId)]);
    const keep = (eventId: string | null) => !inCategory || (eventId !== null && inCategory.has(eventId));
    const kept = suggestions.filter((row) => keep(row.eventId)).map((row) => ({ ...row, status: settledStatus(row, now) }));
    const [failedSteps, aiRuns] = await Promise.all([
      kept.length ? this.prisma.opsAiActionRun.count({ where: { approvalRecordId: { in: kept.map((row) => row.id) }, status: 'failed' } }) : Promise.resolve(0),
      this.prisma.opsAiAuditLog.findMany({
        where: { createdAt: { gte: start, lt: end }, provider: { not: null }, eventId: inCategory ? { in: [...inCategory] } : undefined },
        select: { inputTokens: true, outputTokens: true },
        take: MAX_ROWS,
      }),
    ]);
    return buildAiScorecard({ month, category, suggestions: kept, failedSteps, urgentIssues: issues.filter((row) => keep(row.eventId)), aiRuns });
  }

  private async eventsInCategory(category: AiScorecardQuery['category'] | null, eventIds: Array<string | null>) {
    if (!category) return null;
    const ids = [...new Set(eventIds.filter((id): id is string => Boolean(id)))];
    if (ids.length === 0) return new Set<string>();
    const events = await this.prisma.opsEvent.findMany({ where: { id: { in: ids } }, select: { id: true, eventType: true } });
    return new Set(events.filter((event) => eventCategoryOf(event.eventType) === category).map((event) => event.id));
  }
}
