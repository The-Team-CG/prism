import type { PrismaService } from '@prism/kernel/database';
import { LESSON_MATCH_END, LESSON_MATCH_START } from '@prism/types';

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

export function searchLessonRows(prisma: PrismaService, text: string, limit: number): Promise<LessonRow[]> {
  const headline = `StartSel=${LESSON_MATCH_START}, StopSel=${LESSON_MATCH_END}, MaxFragments=2, MinWords=6, MaxWords=18, FragmentDelimiter=" … "`;
  // Query budget: one ranked full-text query over closed events' insights and wrap-up notes; no per-row queries.
  // QUERY_AUDIT_RAW_SQL: Postgres full-text search over each closed event's insight and wrap-up notes; ranked and capped by the caller's limit.
  return prisma.$queryRaw<LessonRow[]>`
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
      LIMIT ${limit}
    `;
}
