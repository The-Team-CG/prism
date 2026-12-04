import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import { LESSONS_LIMIT, LESSON_MATCH_END, LESSON_MATCH_START, eventCategoryOf, type LessonsQuery, type PrismLesson, type PrismLessons } from '@prism/types';

const CANDIDATES = 200;
const LISTED = 3;

export type LessonRow = {
  eventId: string;
  eventName: string;
  eventType: string;
  eventDate: Date;
  summary: string;
  highlights: unknown;
  risks: unknown;
  snippet: string | null;
};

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
    const headline = `StartSel=${LESSON_MATCH_START}, StopSel=${LESSON_MATCH_END}, MaxFragments=2, MinWords=6, MaxWords=18, FragmentDelimiter=" … "`;
    // QUERY_AUDIT_RAW_SQL: Postgres full-text search over each closed event's insight and wrap-up notes; ranked and capped by CANDIDATES.
    return this.prisma.$queryRaw<LessonRow[]>`
      WITH documents AS (
        SELECT
          insight.event_id,
          concat_ws(' ',
            insight.summary,
            (SELECT string_agg(item, '. ') FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(insight.highlights) = 'array' THEN insight.highlights ELSE '[]'::jsonb END) AS item),
            (SELECT string_agg(risk->>'title', '. ') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(insight.risks) = 'array' THEN insight.risks ELSE '[]'::jsonb END) AS risk),
            wrap_up.sections->'issues'->>'evidence',
            wrap_up.sections->'feedback'->>'evidence'
          ) AS body,
          insight.summary,
          insight.highlights,
          insight.risks
        FROM event_lifecycle.event_insights AS insight
        LEFT JOIN event_lifecycle.event_wrap_ups AS wrap_up ON wrap_up.event_id = insight.event_id
      ), search AS (
        SELECT websearch_to_tsquery('english', ${text}) AS query
      )
      SELECT
        documents.event_id AS "eventId",
        event.event_name AS "eventName",
        event.event_type AS "eventType",
        event.event_date AS "eventDate",
        documents.summary,
        documents.highlights,
        documents.risks,
        ts_headline('english', documents.body, search.query, ${headline}) AS snippet
      FROM documents
      JOIN event_lifecycle.events AS event ON event.id = documents.event_id
      CROSS JOIN search
      WHERE to_tsvector('english', documents.body) @@ search.query
      ORDER BY ts_rank(to_tsvector('english', documents.body), search.query) DESC, event.event_date DESC
      LIMIT ${CANDIDATES}
    `;
  }
}
