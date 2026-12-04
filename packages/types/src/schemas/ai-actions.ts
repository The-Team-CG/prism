import { z } from "zod";
import type { PrismUserRole } from "../event-ops/core.js";
import { eventCategorySchema } from "./event-categories.js";
import { riskLevelSchema, scopeChangeImpactSchema, type RiskLevel, type ScopeChangeCategory, type ScopeChangeImpactInput } from "./scope-change-risk-inputs.js";
import { stageTargetCountSchema } from "./stage-targets.js";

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
  z.object({
    kind: z.literal("record_supplier_problem"),
    supplierId: recordIdSchema,
    supplierName: z.string().trim().min(1).max(200),
    problemKey: recordIdSchema,
    summary: z.string().trim().min(1).max(1000),
  }).strict(),
  z.object({
    kind: z.literal("raise_event_risk"),
    eventId: recordIdSchema,
    level: riskLevelSchema,
    fromLevel: riskLevelSchema.nullable(),
    revision: z.number().int().min(0),
    note: z.string().trim().min(1).max(1000),
  }).strict(),
  z.object({
    kind: z.literal("tell_client_still_reviewing"),
    inquiryId: recordIdSchema,
    clientName: z.string().trim().min(1).max(200),
    eventName: z.string().trim().min(1).max(200),
    replyBy: z.string().datetime(),
  }).strict(),
  z.object({
    kind: z.literal("start_change_review"),
    eventId: recordIdSchema,
    requestId: recordIdSchema,
    title: z.string().trim().min(1).max(200),
    impacts: scopeChangeImpactSchema,
    note: z.string().trim().min(1).max(1000),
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
  record_supplier_problem: { changeType: "normal", ownerRole: "pmcm-admin", dailyCap: 10 },
  raise_event_risk: { changeType: "normal", ownerRole: "pmcm-admin", dailyCap: 20 },
  tell_client_still_reviewing: { changeType: "normal", ownerRole: "pmcm-admin", dailyCap: 20 },
  start_change_review: { changeType: "normal", ownerRole: "pmcm-admin", dailyCap: 20 },
};

export const AI_ACTION_DESCRIPTIONS: Record<AiActionKind, string> = {
  request_supplier_quote: "Finds a replacement supplier and asks them to quote",
  log_urgent_issue: "Logs an urgent problem on the event day",
  ask_to_call_supplier: "Asks someone on site to call a late supplier",
  remind_supplier_to_quote: "Reminds a supplier who hasn't sent their quote, using PMCM's template",
  record_supplier_problem: "Notes a supplier's repeat problems, so they're suggested last as a replacement",
  raise_event_risk: "Raises an event's risk level when a supplier withdraws, a payment is overdue or a serious risk is open",
  tell_client_still_reviewing: "Tells a client PMCM is still reviewing their inquiry when it's past the 24-hour reply target",
  start_change_review: "Starts the review of a client's change request with its likely impact ticked",
};

export const AI_STANDARD_ACTION_KINDS = (Object.keys(AI_ACTION_CATALOG) as AiActionKind[]).filter((kind) => AI_ACTION_CATALOG[kind].changeType === "standard");

export const AI_EVENT_DAY_FEATURE = "P.R.I.S.M event day";
export const AI_SMALL_JOBS_FEATURE = "P.R.I.S.M small jobs";
export const AI_REPEAT_PROBLEMS_FEATURE = "P.R.I.S.M repeat problems";
export const AI_RISK_CHECK_FEATURE = "P.R.I.S.M risk check";
export const AI_STAGE_TARGETS_FEATURE = "P.R.I.S.M on-time targets";
export const AI_CHANGE_IMPACT_FEATURE = "P.R.I.S.M change impact";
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
    case "record_supplier_problem":
      return `Note the repeat problems on ${action.supplierName}'s record`;
    case "tell_client_still_reviewing":
      return `Email ${action.clientName} that PMCM is still reviewing their inquiry`;
    case "start_change_review":
      return changeReviewLabel(action.title, action.impacts);
    case "raise_event_risk":
      return `Raise the risk level ${action.fromLevel ? `from ${RISK_LEVEL_WORDS[action.fromLevel]} ` : ""}to ${RISK_LEVEL_WORDS[action.level]}`;
  }
}

export const AI_DECLINE_REASONS = ["already_handled", "wrong_supplier", "not_needed", "other"] as const;
export const aiDeclineReasonSchema = z.enum(AI_DECLINE_REASONS);
export type AiDeclineReason = z.infer<typeof aiDeclineReasonSchema>;

export const approveAiSuggestionSchema = z.object({
  skippedSteps: z.array(z.number().int().min(0).max(AI_SUGGESTION_MAX_STEPS - 1)).max(AI_SUGGESTION_MAX_STEPS).default([]),
  changeImpacts: scopeChangeImpactSchema.optional(),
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

export const AI_EVENT_DAY_OUTCOMES = ["arrived", "escalated", "escalated_unanswered"] as const;
export const AI_FOLLOW_UP_OUTCOMES = ["quote_on_time", "quote_missed", "replied_on_time", "reply_missed"] as const;
export const AI_VERIFIED_OUTCOMES = [...AI_EVENT_DAY_OUTCOMES, ...AI_FOLLOW_UP_OUTCOMES] as const;
export type AiVerifiedOutcome = (typeof AI_VERIFIED_OUTCOMES)[number];

export const AI_SUGGESTION_TOPICS = ["late_supplier", "quote_reminder", "repeat_problems", "risk", "inquiry_reply", "change", "replacement", "other"] as const;
export type AiSuggestionTopic = (typeof AI_SUGGESTION_TOPICS)[number];

export const riskCheckFactsSchema = z.object({
  eventName: z.string(),
  level: riskLevelSchema,
  reasons: z.array(z.string().min(1)).min(1).max(10),
});
export type RiskCheckFacts = z.infer<typeof riskCheckFactsSchema>;

export const changeImpactFactsSchema = z.object({
  requestId: z.string(),
  category: z.string(),
  suppliers: z.array(z.object({ name: z.string(), category: z.string() })).max(20),
  unpaid: z.array(z.object({ label: z.string(), remaining: z.number(), dueAt: z.string().datetime() })).max(10),
  frozen: z.boolean(),
});
export type ChangeImpactFacts = z.infer<typeof changeImpactFactsSchema>;

export const lateSupplierFactsSchema = z.object({
  requestId: z.string(),
  supplierName: z.string(),
  category: z.string(),
  ingressAt: z.string(),
  eventName: z.string(),
  contactName: z.string().optional(),
  phone: z.string().optional(),
});
export type LateSupplierFacts = z.infer<typeof lateSupplierFactsSchema>;

export type PrismAiReplacementCandidate = {
  supplierName: string;
  tier: string;
  reliability: number;
  priorPmcmEvents: number;
  reason: string;
};

export type PrismAiSuggestionEvidence =
  | { kind: "risk"; fromLevel: RiskLevel | null; level: RiskLevel; reasons: string[] }
  | { kind: "change"; title: string; impacts: ScopeChangeImpactInput; suppliers: ChangeImpactFacts["suppliers"]; unpaid: ChangeImpactFacts["unpaid"]; frozen: boolean }
  | { kind: "repeat_problems"; supplierName: string; category: string; incidents: SupplierProblemFacts["incidents"] }
  | { kind: "replacement"; withdrawn: { supplierName: string; category: string } | null; candidates: PrismAiReplacementCandidate[] };

export type PrismAiSuggestionCard = {
  topic: AiSuggestionTopic;
  about: string | null;
  why: string;
  evidence: PrismAiSuggestionEvidence | null;
  decideBy: string | null;
  checkBackAt?: string | null;
  steps: PrismAiSuggestionStep[];
};

export function lateSupplierContact(facts: unknown): PrismAiEventSuggestion["supplier"] {
  const parsed = lateSupplierFactsSchema.safeParse(facts);
  if (!parsed.success) return null;
  const { supplierName, category, ingressAt, contactName, phone } = parsed.data;
  return { name: supplierName, category, dueAt: ingressAt, contactName: contactName || null, phone: phone || null };
}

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

export const RISK_LEVEL_WORDS: Record<RiskLevel, string> = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };

export function aiRiskCheckWords(action: Extract<AiAction, { kind: "raise_event_risk" }>): { label: string; why: string } {
  return { label: `Risk level should be ${RISK_LEVEL_WORDS[action.level]}`, why: action.note };
}

const LIKELY_SCOPE_CHANGE_IMPACT: Record<ScopeChangeCategory, ScopeChangeImpactInput> = {
  program: { billing: false, supplier: true, coordinator: true, floorplan: false },
  venue: { billing: true, supplier: true, coordinator: true, floorplan: true },
  guest_count: { billing: true, supplier: true, coordinator: false, floorplan: true },
  styling: { billing: true, supplier: true, coordinator: false, floorplan: true },
  supplier: { billing: true, supplier: true, coordinator: false, floorplan: false },
  schedule: { billing: true, supplier: true, coordinator: true, floorplan: false },
  other: { billing: false, supplier: false, coordinator: false, floorplan: false },
};

export function likelyScopeChangeImpact(category: ScopeChangeCategory): ScopeChangeImpactInput {
  return LIKELY_SCOPE_CHANGE_IMPACT[category];
}

const SCOPE_CHANGE_IMPACT_WORDS: Record<keyof ScopeChangeImpactInput, string> = { billing: "billing", supplier: "suppliers", coordinator: "coordinators", floorplan: "the floor plan" };

export function scopeChangeImpactWords(impacts: ScopeChangeImpactInput): string {
  const areas = (Object.keys(SCOPE_CHANGE_IMPACT_WORDS) as Array<keyof ScopeChangeImpactInput>).filter((area) => impacts[area]).map((area) => SCOPE_CHANGE_IMPACT_WORDS[area]);
  if (areas.length === 0) return "nothing";
  return areas.length === 1 ? areas[0] : `${areas.slice(0, -1).join(", ")} and ${areas[areas.length - 1]}`;
}

export function changeReviewLabel(title: string, impacts: ScopeChangeImpactInput): string {
  return `Start reviewing "${title}" with ${scopeChangeImpactWords(impacts)} ticked as likely affected`;
}

export function aiChangeImpactWords(action: Extract<AiAction, { kind: "start_change_review" }>): { label: string; why: string } {
  return { label: `Client asked for a change: ${action.title}`, why: action.note };
}

export function inquiryStillReviewingText(eventName: string, replyBy: string): string {
  const day = new Date(replyBy).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
  return `Thank you for your inquiry for ${eventName}. PMCM is still reviewing it and will reply by ${day}.`;
}

export function aiStageTargetWords(action: Extract<AiAction, { kind: "tell_client_still_reviewing" }>): { label: string; why: string } {
  return { label: `${action.clientName} is waiting for a reply`, why: `${action.clientName}'s inquiry for ${action.eventName} is past PMCM's 24-hour reply target.` };
}

export const SUPPLIER_PROBLEM_THRESHOLD = 3;
export const SUPPLIER_PROBLEM_WINDOW_DAYS = 90;
export const SUPPLIER_PROBLEM_NOTE_KEY_PREFIX = "supplier-problem-note:";

export const SUPPLIER_INCIDENT_KINDS = ["late", "no_show", "withdrew", "contract_mismatch", "pmcm_note"] as const;
export type SupplierIncidentKind = (typeof SUPPLIER_INCIDENT_KINDS)[number];

const SUPPLIER_INCIDENT_WORDS: Record<SupplierIncidentKind, string> = {
  late: "Late",
  no_show: "Didn't show up",
  withdrew: "Withdrew",
  contract_mismatch: "Didn't match the contract",
  pmcm_note: "PMCM note",
};

export type SupplierIncident = { kind: SupplierIncidentKind; eventName: string | null; at: string };

export const SUPPLIER_PROBLEM_SUMMARY_INCIDENTS = 5;

export const supplierProblemFactsSchema = z.object({
  supplierId: z.string(),
  supplierName: z.string(),
  category: z.string(),
  incidents: z.array(z.object({ kind: z.enum(SUPPLIER_INCIDENT_KINDS), eventName: z.string().nullable(), at: z.string() })).min(1).max(10),
});
export type SupplierProblemFacts = z.infer<typeof supplierProblemFactsSchema>;

export const SUPPLIER_INCIDENT_LABELS = SUPPLIER_INCIDENT_WORDS;

export function supplierProblemSummary(input: { supplierName: string; category: string; count: number; incidents: readonly SupplierIncident[] }): string {
  const lines = input.incidents.slice(0, SUPPLIER_PROBLEM_SUMMARY_INCIDENTS).map((incident) => {
    const day = new Date(incident.at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Manila" });
    return `${SUPPLIER_INCIDENT_WORDS[incident.kind]}${incident.eventName ? ` at ${incident.eventName}` : ""} (${day})`;
  });
  return `${input.supplierName} (${input.category}) had ${input.count} problems in ${SUPPLIER_PROBLEM_WINDOW_DAYS} days. ${input.count > lines.length ? "Latest: " : ""}${lines.join("; ")}.`;
}

export function aiRepeatProblemWords(action: Extract<AiAction, { kind: "record_supplier_problem" }>): { label: string; why: string } {
  return { label: `${action.supplierName} keeps having problems`, why: action.summary };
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
  outcome: z.enum(AI_EVENT_DAY_OUTCOMES).nullable(),
  checkedAt: z.string().nullable(),
  steps: z.array(z.object({ step: z.number().int(), label: z.string() })),
  runs: z.array(aiActionRunSchema),
  supplier: z.object({
    name: z.string(),
    category: z.string(),
    dueAt: z.string(),
    contactName: z.string().nullable(),
    phone: z.string().nullable(),
  }).nullable(),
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
    doneOnItsOwn: z.number().int().nullable(),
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

const followUpCountSchema = z.object({ checked: z.number().int(), worked: z.number().int() });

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
  onTimeTargets: z.array(stageTargetCountSchema),
  aiUse: z.object({ runs: z.number().int(), inputTokens: z.number().int(), outputTokens: z.number().int() }),
  followUps: z.object({
    quoteReminders: followUpCountSchema,
    stillReviewing: followUpCountSchema,
  }),
});
export type PrismAiScorecard = z.infer<typeof aiScorecardSchema>;
