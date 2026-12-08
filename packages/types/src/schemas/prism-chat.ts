import { z } from "zod";
import { nonEmptyStringSchema } from "./common.js";

export const PRISM_CHAT_LIMITS = {
  questionChars: 500,
  answerChars: 1_500,
  historyTurns: 6,
  questionsPerHour: 30,
  toolCalls: 6,
  rowsPerPack: 50,
  rowsPerBlock: 20,
  onsiteWindowHours: 12,
  programChars: 6_000,
} as const;

export const PRISM_CHAT_MODES = ["planning", "onsite"] as const;
export const prismChatModeSchema = z.enum(PRISM_CHAT_MODES);
export type PrismChatMode = z.infer<typeof prismChatModeSchema>;

export const PRISM_CHAT_PACKS = ["overview", "suppliers", "tasks", "problems", "guests", "payments", "compliance"] as const;
export const prismChatPackSchema = z.enum(PRISM_CHAT_PACKS);
export type PrismChatPack = z.infer<typeof prismChatPackSchema>;
export const PRISM_CHAT_ONSITE_PACKS: readonly PrismChatPack[] = ["overview", "suppliers", "tasks", "problems", "guests"];

export const PRISM_CHAT_MEASURES = ["suppliers_confirmed", "suppliers_arrived", "tasks_done", "guests_checked_in", "payments_received"] as const;
export const prismChatMeasureSchema = z.enum(PRISM_CHAT_MEASURES);
export type PrismChatMeasure = z.infer<typeof prismChatMeasureSchema>;
export const PRISM_CHAT_ONSITE_MEASURES: readonly PrismChatMeasure[] = ["suppliers_arrived", "tasks_done", "guests_checked_in"];

export const PRISM_CHAT_ACTIONS = ["handle_late_supplier", "remind_supplier_to_quote"] as const;
export const prismChatActionSchema = z.enum(PRISM_CHAT_ACTIONS);
export type PrismChatAction = z.infer<typeof prismChatActionSchema>;

export const prismChatLookupSchema = z.object({}).strict();

const chatTurnSchema = z.object({
  question: nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.questionChars),
  answer: nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.answerChars),
}).strict();

export const askPrismChatSchema = z.object({
  question: z.string().trim().min(3).max(PRISM_CHAT_LIMITS.questionChars),
  history: z.array(chatTurnSchema).max(PRISM_CHAT_LIMITS.historyTurns).default([]),
}).strict();
export type AskPrismChatInput = z.input<typeof askPrismChatSchema>;

export const prismChatInputSchema = z.object({
  question: z.string().trim().min(3).max(PRISM_CHAT_LIMITS.questionChars),
  history: z.array(chatTurnSchema).max(PRISM_CHAT_LIMITS.historyTurns),
  mode: prismChatModeSchema,
  event: z.object({
    eventType: z.string().trim().max(120),
    phase: z.string().trim().max(40),
    hoursUntilEvent: z.number().int(),
  }).strict(),
  allowed: z.object({
    measures: z.array(prismChatMeasureSchema).max(PRISM_CHAT_MEASURES.length),
    actions: z.array(prismChatActionSchema).max(PRISM_CHAT_ACTIONS.length),
  }).strict(),
}).strict();
export type PrismChatInput = z.infer<typeof prismChatInputSchema>;

export const PRISM_CHAT_ROOT = "Answer";
export const PRISM_CHAT_MAX_PARTS = 8;

export function prismChatRootSchema(parts: readonly [z.core.$ZodType, z.core.$ZodType, ...z.core.$ZodType[]]) {
  return z.object({ blocks: z.array(z.union(parts)) });
}

const chatRefSchema = z.string().regex(/^[a-z]\d{1,3}$/);
const alertToneSchema = z.enum(["urgent", "heads_up"]);

export const prismChatModelPartSchemas = {
  Text: z.object({ text: nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.answerChars) }).strict(),
  Alert: z.object({ tone: alertToneSchema, text: nonEmptyStringSchema.max(300) }).strict(),
  Records: z.object({ title: nonEmptyStringSchema.max(120), refs: z.array(chatRefSchema).min(1).max(PRISM_CHAT_LIMITS.rowsPerBlock) }).strict(),
  Progress: z.object({ measure: prismChatMeasureSchema }).strict(),
  Checklist: z.object({ title: nonEmptyStringSchema.max(120), items: z.array(nonEmptyStringSchema.max(200)).min(1).max(6) }).strict(),
  Suggest: z.object({ action: prismChatActionSchema, ref: chatRefSchema }).strict(),
  FollowUps: z.object({ options: z.array(nonEmptyStringSchema.max(120)).min(1).max(3) }).strict(),
} as const;
export type PrismChatModelPartName = keyof typeof prismChatModelPartSchemas;
export type PrismChatModelPart = {
  [K in PrismChatModelPartName]: { name: K; props: z.infer<(typeof prismChatModelPartSchemas)[K]> };
}[PrismChatModelPartName];

export const prismChatModelOutputSchema = z.object({
  program: nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.programChars),
}).strict();
export type PrismChatModelOutput = z.infer<typeof prismChatModelOutputSchema>;

export const prismChatRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  detail: z.string(),
  flagged: z.boolean(),
});
export type PrismChatRow = z.infer<typeof prismChatRowSchema>;

export const prismChatSuggestionSchema = z.object({
  id: z.string(),
  label: z.string(),
  why: z.string(),
  decideBy: z.string().nullable(),
  pending: z.boolean(),
  steps: z.array(z.object({ step: z.number().int().min(0), label: z.string() })),
});
export type PrismChatSuggestion = z.infer<typeof prismChatSuggestionSchema>;

export const prismChatPartSchemas = {
  Text: z.object({ text: z.string() }),
  Alert: z.object({ tone: alertToneSchema, text: z.string() }),
  Limit: z.object({ text: z.string() }),
  Records: z.object({ title: z.string(), pack: prismChatPackSchema, rows: z.array(prismChatRowSchema) }),
  Progress: z.object({ label: z.string(), done: z.number().nonnegative(), total: z.number().nonnegative(), unit: z.enum(["count", "peso"]) }),
  Checklist: z.object({ title: z.string(), items: z.array(z.string()) }),
  Suggestion: z.object({ suggestion: prismChatSuggestionSchema }),
  FollowUps: z.object({ options: z.array(z.string()) }),
} as const;
export type PrismChatPartName = keyof typeof prismChatPartSchemas;
export type PrismChatPart = {
  [K in PrismChatPartName]: { name: K; props: z.infer<(typeof prismChatPartSchemas)[K]> };
}[PrismChatPartName];

export const prismChatAnswerSchema = z.object({
  mode: prismChatModeSchema,
  program: z.string(),
  summary: z.string(),
  questionsLeft: z.number().int().nonnegative(),
});
export type PrismChatAnswer = z.infer<typeof prismChatAnswerSchema>;

export const prismChatStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("preview"), program: z.string() }),
  z.object({ type: z.literal("answer"), answer: prismChatAnswerSchema }),
]);
export type PrismChatStreamEvent = z.infer<typeof prismChatStreamEventSchema>;
