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

const chatRefSchema = z.string().regex(/^[a-z]\d{1,3}$/);
const textSchema = nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.answerChars);
const alertSchema = z.object({ kind: z.literal("alert"), tone: z.enum(["urgent", "heads_up"]), text: nonEmptyStringSchema.max(300) }).strict();
const checklistSchema = z.object({ kind: z.literal("checklist"), title: nonEmptyStringSchema.max(120), items: z.array(nonEmptyStringSchema.max(200)).min(1).max(6) }).strict();
const choicesSchema = z.object({ kind: z.literal("choices"), options: z.array(nonEmptyStringSchema.max(120)).min(1).max(3) }).strict();

export const prismChatModelOutputSchema = z.object({
  blocks: z.array(z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("text"), text: textSchema }).strict(),
    alertSchema,
    z.object({ kind: z.literal("records"), title: nonEmptyStringSchema.max(120), refs: z.array(chatRefSchema).min(1).max(PRISM_CHAT_LIMITS.rowsPerBlock) }).strict(),
    z.object({ kind: z.literal("progress"), measure: prismChatMeasureSchema }).strict(),
    checklistSchema,
    z.object({ kind: z.literal("action"), action: prismChatActionSchema, ref: chatRefSchema }).strict(),
    choicesSchema,
  ])).min(1).max(8),
}).strict();
export type PrismChatModelOutput = z.infer<typeof prismChatModelOutputSchema>;
export type PrismChatModelBlock = PrismChatModelOutput["blocks"][number];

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

export const prismChatBlockSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string() }),
  alertSchema,
  z.object({ kind: z.literal("records"), title: z.string(), pack: prismChatPackSchema, rows: z.array(prismChatRowSchema) }),
  z.object({ kind: z.literal("progress"), label: z.string(), done: z.number().nonnegative(), total: z.number().nonnegative(), unit: z.enum(["count", "peso"]) }),
  checklistSchema,
  z.object({ kind: z.literal("action"), suggestion: prismChatSuggestionSchema }),
  z.object({ kind: z.literal("limit"), text: z.string() }),
  choicesSchema,
]);
export type PrismChatBlock = z.infer<typeof prismChatBlockSchema>;

export const prismChatAnswerSchema = z.object({
  mode: prismChatModeSchema,
  blocks: z.array(prismChatBlockSchema),
  questionsLeft: z.number().int().nonnegative(),
});
export type PrismChatAnswer = z.infer<typeof prismChatAnswerSchema>;
