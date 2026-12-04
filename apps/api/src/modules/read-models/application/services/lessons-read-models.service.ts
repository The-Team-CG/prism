import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import { LESSONS_LIMIT, eventCategoryOf, type LessonsQuery, type PrismLesson, type PrismLessons } from '@prism/types';
import { searchLessonRows, type LessonRow } from '../queries/lessons.queries';

const CANDIDATES = 200;
const LISTED = 3;

const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const riskTitles = (value: unknown) => (Array.isArray(value)
  ? value.flatMap((risk) => (risk && typeof risk === 'object' && typeof (risk as { title?: unknown }).title === 'string' ? [(risk as { title: string }).title] : []))
  : []);

export function toLessons(rows: readonly LessonRow[], category: LessonsQuery['category']): PrismLesson[] {
  return rows
    .map((row) => ({ row, category: eventCategoryOf(row.eventType) }))
    .filter((entry) => !category || entry.category === category)
    .slice(0, LESSONS_LIMIT)
    .map(({ row, category: eventCategory }) => ({
      eventId: row.eventId,
      eventName: row.eventName,
      eventDate: row.eventDate.toISOString(),
      category: eventCategory,
      summary: row.summary,
      snippet: row.snippet,
      highlights: strings(row.highlights).slice(0, LISTED),
      risks: riskTitles(row.risks).slice(0, LISTED),
    }));
}

@Injectable()
export class LessonsReadModelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: EventAccessPolicyService,
  ) {}

  async search(query: LessonsQuery, actor: ResolvedEventOpsActor): Promise<PrismLessons> {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin], 'lessons from past events');
    const rows = query.q ? await this.matching(query.q) : await this.latest();
    return { items: toLessons(rows, query.category) };
  }

  private async latest(): Promise<LessonRow[]> {
    const insights = await this.prisma.opsEventInsight.findMany({
      select: { eventId: true, summary: true, highlights: true, risks: true, event: { select: { eventName: true, eventType: true, eventDate: true } } },
      orderBy: [{ generatedAt: 'desc' }, { id: 'desc' }],
      take: CANDIDATES,
    });
    return insights.map((insight) => ({ eventId: insight.eventId, ...insight.event, summary: insight.summary, highlights: insight.highlights, risks: insight.risks, snippet: null }));
  }

  private matching(text: string): Promise<LessonRow[]> {
    return searchLessonRows(this.prisma, text, CANDIDATES);
  }
}
