import { z } from "zod";
import type { PrismUserRole } from "../event-ops/core.js";
import { eventCategorySchema } from "./event-categories.js";

export const AI_CHANGE_TYPES = ["standard", "normal", "emergency"] as const;
export const aiChangeTypeSchema = z.enum(AI_CHANGE_TYPES);
export type AiChangeType = z.infer<typeof aiChangeTypeSchema>;

const recordIdSchema = z.string().trim().min(1).max(120);

export const aiActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("request_supplier_quote"),
    eventId: recordIdSchema,
    categoryId: recordIdSchema,
    supplierId: recordIdSchema,
    supplierName: z.string().trim().min(1).max(200),
  }).strict(),
  z.object({
    kind: z.literal("log_urgent_issue"),
    eventId: recordIdSchema,
    requestId: recordIdSchema,
    supplierName: z.string().trim().min(1).max(200),
    category: z.string().trim().min(1).max(200),
  }).strict(),
  z.object({
    kind: z.literal("remind_supplier_to_quote"),
    eventId: recordIdSchema,
    requestId: recordIdSchema,
    supplierName: z.string().trim().min(1).max(200),
    category: z.string().trim().min(1).max(200),
    dueAt: z.string().datetime(),
  }).strict(),
  z.object({
    kind: z.literal("ask_to_call_supplier"),
    eventId: recordIdSchema,
    requestId: recordIdSchema,
    supplierName: z.string().trim().min(1).max(200),
  }).strict(),
]);
export type AiAction = z.infer<typeof aiActionSchema>;
export type AiActionKind = AiAction["kind"];

export type AiActionCatalogEntry = {
  changeType: AiChangeType;
  ownerRole: PrismUserRole;
  dailyCap: number;
};

export const AI_ACTION_CATALOG: Record<AiActionKind, AiActionCatalogEntry> = {
  request_supplier_quote: { changeType: "normal", ownerRole: "pmcm-admin", dailyCap: 10 },
  log_urgent_issue: { changeType: "emergency", ownerRole: "coordinator", dailyCap: 20 },
  ask_to_call_supplier: { changeType: "emergency", ownerRole: "coordinator", dailyCap: 20 },
  remind_supplier_to_quote: { changeType: "standard", ownerRole: "pmcm-admin", dailyCap: 30 },
};

export const AI_ACTION_DESCRIPTIONS: Record<AiActionKind, string> = {
  request_supplier_quote: "Finds a replacement supplier and asks them to quote",
  log_urgent_issue: "Logs an urgent problem on the event day",
  ask_to_call_supplier: "Asks someone on site to call a late supplier",
  remind_supplier_to_quote: "Reminds a supplier who hasn't sent their quote, using PMCM's template",
};

export const AI_STANDARD_ACTION_KINDS = (Object.keys(AI_ACTION_CATALOG) as AiActionKind[]).filter((kind) => AI_ACTION_CATALOG[kind].changeType === "standard");

export const AI_EVENT_DAY_FEATURE = "P.R.I.S.M event day";
export const AI_SMALL_JOBS_FEATURE = "P.R.I.S.M small jobs";
export const AI_SUGGESTION_MAX_STEPS = 5;
export const aiProposedActionsSchema = z.array(aiActionSchema).max(AI_SUGGESTION_MAX_STEPS);

export function aiActionLabel(action: AiAction): string {
  switch (action.kind) {
    case "request_supplier_quote":
      return `Ask ${action.supplierName} for a quote`;
    case "log_urgent_issue":
      return `Log an urgent problem: ${action.supplierName} hasn't arrived`;
    case "ask_to_call_supplier":
      return `Add a task to call ${action.supplierName} now`;
    case "remind_supplier_to_quote":
      return `Remind ${action.supplierName} to send their ${action.category} quote`;
  }
}

export const AI_DECLINE_REASONS = ["already_handled", "wrong_supplier", "not_needed", "other"] as const;
export const aiDeclineReasonSchema = z.enum(AI_DECLINE_REASONS);
export type AiDeclineReason = z.infer<typeof aiDeclineReasonSchema>;

export const approveAiSuggestionSchema = z.object({
  skippedSteps: z.array(z.number().int().min(0).max(AI_SUGGESTION_MAX_STEPS - 1)).max(AI_SUGGESTION_MAX_STEPS).default([]),
}).strict();
export type ApproveAiSuggestionInput = z.input<typeof approveAiSuggestionSchema>;

export const declineAiSuggestionSchema = z.object({
  reason: aiDeclineReasonSchema.optional(),
  note: z.string().trim().max(500).optional(),
}).strict();
export type DeclineAiSuggestionInput = z.infer<typeof declineAiSuggestionSchema>;

export const AI_ACTION_RUN_STATUSES = ["pending", "running", "done", "failed", "skipped"] as const;
export const aiActionRunStatusSchema = z.enum(AI_ACTION_RUN_STATUSES);
export type AiActionRunStatus = z.infer<typeof aiActionRunStatusSchema>;

export const aiActionRunSchema = z.object({
  step: z.number().int().min(0),
  kind: z.string(),
  label: z.string(),
  status: aiActionRunStatusSchema,
  error: z.string().nullable(),
  finishedAt: z.string().nullable(),
});
export type PrismAiActionRun = z.infer<typeof aiActionRunSchema>;

export const aiSuggestionDecisionSchema = z.object({
  id: z.string(),
  status: z.enum(["approved", "rejected"]),
  runs: z.array(aiActionRunSchema),
});
export type PrismAiSuggestionDecision = z.infer<typeof aiSuggestionDecisionSchema>;

export type PrismAiSuggestionMessage = {
  recipient: string;
  channels: string;
  text: string;
};

export type PrismAiSuggestionStep = {
  step: number;
  label: string;
  message: PrismAiSuggestionMessage | null;
};

export const AI_VERIFIED_OUTCOMES = ["arrived", "escalated", "escalated_unanswered"] as const;
export type AiVerifiedOutcome = (typeof AI_VERIFIED_OUTCOMES)[number];

export type PrismAiSuggestionCard = {
  why: string;
  decideBy: string | null;
  checkBackAt?: string | null;
  steps: PrismAiSuggestionStep[];
};

export function aiEventDayWords(facts: unknown): { label: string; why: string } {
  const value = (facts && typeof facts === "object" ? facts : {}) as Record<string, unknown>;
  const supplier = typeof value.supplierName === "string" ? value.supplierName : "A supplier";
  const category = typeof value.category === "string" ? ` (${value.category})` : "";
  const due = typeof value.ingressAt === "string"
    ? ` was due at ${new Date(value.ingressAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" })} and`
    : "";
  return { label: `${supplier} hasn't arrived`, why: `${supplier}${category}${due} hasn't checked in.` };
}

export function aiQuoteReminderWords(reminder: Extract<AiAction, { kind: "remind_supplier_to_quote" }>): { label: string; why: string } {
  const due = new Date(reminder.dueAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
  return {
    label: `Remind ${reminder.supplierName} about their quote`,
    why: `${reminder.supplierName} hasn't replied to PMCM's ${reminder.category} quote request, due ${due}.`,
  };
}

export const AI_EVENT_SUGGESTION_STATUSES = ["pending", "approved", "rejected", "expired"] as const;

export const aiEventSuggestionSchema = z.object({
  id: z.string(),
  label: z.string(),
  why: z.string(),
  status: z.enum(AI_EVENT_SUGGESTION_STATUSES),
  createdAt: z.string(),
  decideBy: z.string().nullable(),
  decidedBy: z.string().nullable(),
  decidedAt: z.string().nullable(),
  checkBackAt: z.string().nullable(),
  outcome: z.enum(AI_VERIFIED_OUTCOMES).nullable(),
  checkedAt: z.string().nullable(),
  steps: z.array(z.object({ step: z.number().int(), label: z.string() })),
  runs: z.array(aiActionRunSchema),
});
export type PrismAiEventSuggestion = z.infer<typeof aiEventSuggestionSchema>;
export const aiEventSuggestionsSchema = z.object({ items: z.array(aiEventSuggestionSchema) });

export const aiAutonomySchema = z.object({
  standardChanges: z.boolean(),
  jobs: z.array(z.object({
    kind: z.string(),
    description: z.string(),
    changeType: aiChangeTypeSchema,
    ownerRole: z.string(),
    dailyCap: z.number().int(),
    askFirst: z.boolean(),
  })),
  pausedEventIds: z.array(z.string()),
});
export type PrismAiAutonomy = z.infer<typeof aiAutonomySchema>;

export const updateAiAutonomySchema = z.object({
  standardChanges: z.boolean().optional(),
  askFirst: z.object({ kind: z.string().trim().min(1).max(60), value: z.boolean() }).strict().optional(),
  pausedEvent: z.object({ eventId: recordIdSchema, paused: z.boolean() }).strict().optional(),
}).strict().refine((value) => value.standardChanges !== undefined || value.askFirst !== undefined || value.pausedEvent !== undefined, "Change at least one setting");
export type UpdateAiAutonomyInput = z.infer<typeof updateAiAutonomySchema>;

export const aiScorecardQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  category: eventCategorySchema.optional(),
}).strict();
export type AiScorecardQuery = z.infer<typeof aiScorecardQuerySchema>;

const minutesSchema = z.number().nonnegative().nullable();

export const aiScorecardSchema = z.object({
  month: z.string(),
  category: eventCategorySchema.nullable(),
  suggestions: z.object({
    total: z.number().int(),
    saidYes: z.number().int(),
    notNow: z.number().int(),
    ranOutOfTime: z.number().int(),
    waiting: z.number().int(),
    untickedSteps: z.number().int(),
    failedSteps: z.number().int(),
  }),
  doneForYou: z.number().int(),
  notNowReasons: z.array(z.object({ reason: z.string(), count: z.number().int() })),
  eventDay: z.object({
    noticed: z.number().int(),
    saidYes: z.number().int(),
    medianMinutesToYes: minutesSchema,
    medianMinutesToClosed: minutesSchema,
    closedAfterArrival: z.number().int(),
    sentToPmcm: z.number().int(),
    nobodyAnswered: z.number().int(),
  }),
  urgentProblems: z.object({ handled: z.number().int(), onTime: z.number().int(), late: z.number().int() }),
  aiUse: z.object({ runs: z.number().int(), inputTokens: z.number().int(), outputTokens: z.number().int() }),
});
export type PrismAiScorecard = z.infer<typeof aiScorecardSchema>;
