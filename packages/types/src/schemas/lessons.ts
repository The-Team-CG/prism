import { z } from "zod";
import { eventCategorySchema } from "./event-categories.js";

export const LESSONS_LIMIT = 20;
export const LESSON_MATCH_START = "<<";
export const LESSON_MATCH_END = ">>";

export const lessonsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  category: eventCategorySchema.optional(),
}).strict();
export type LessonsQuery = z.infer<typeof lessonsQuerySchema>;

export const lessonSchema = z.object({
  eventId: z.string(),
  eventName: z.string(),
  eventDate: z.string(),
  category: eventCategorySchema,
  summary: z.string(),
  snippet: z.string().nullable(),
  highlights: z.array(z.string()),
  risks: z.array(z.string()),
});
export type PrismLesson = z.infer<typeof lessonSchema>;

export const lessonsSchema = z.object({ items: z.array(lessonSchema) });
export type PrismLessons = z.infer<typeof lessonsSchema>;

export function lessonSnippetParts(snippet: string): Array<{ text: string; match: boolean }> {
  return snippet.split(LESSON_MATCH_START).flatMap((chunk, index) => {
    if (index === 0) return chunk ? [{ text: chunk, match: false }] : [];
    const [match, rest = ""] = chunk.split(LESSON_MATCH_END);
    return [{ text: match, match: true }, ...(rest ? [{ text: rest, match: false }] : [])];
  });
}
