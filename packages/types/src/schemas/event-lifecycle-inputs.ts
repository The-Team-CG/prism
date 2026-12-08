import { z } from "zod";
import {
  isoDateStringSchema,
  nonEmptyStringSchema,
  optionalTrimmedStringSchema,
  privacyConsentSchema,
} from "./common.js";
import { inquiryStructuredDetailsSchema } from "./inquiry-details.js";
const eventDecisionFields = z.object({
  decision: z.enum(["cancelled", "postponed", "date_to_be_confirmed"]),
  reason: nonEmptyStringSchema,
  newEventDate: isoDateStringSchema.optional(),
  cancellationFeeAmount: z.number().int().nonnegative().default(0),
  depositTreatment: z.enum(["retain", "credit", "waive", "pending_review"]).default("pending_review"),
  supplierImpact: z.enum(["release_obligations", "preserve_obligations", "pending_review"]).default("pending_review"),
  freezeExceptionId: optionalTrimmedStringSchema,
  idempotencyKey: nonEmptyStringSchema.optional(),
});

type EventDecisionFields = z.infer<typeof eventDecisionFields>;

function refineEventDecision(value: EventDecisionFields, ctx: z.RefinementCtx) {
  if (value.decision === "postponed" && !value.newEventDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["newEventDate"], message: "A new date is required for postponement" });
  }
  if (value.supplierImpact === "pending_review") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["supplierImpact"], message: "Supplier impact must be resolved before recording this decision" });
  }
  if (value.decision !== "cancelled" && value.cancellationFeeAmount > 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cancellationFeeAmount"], message: "Only a cancellation can carry a cancellation fee" });
  }
  const billingRequiresTreatment = value.decision === "cancelled" || value.cancellationFeeAmount > 0;
  if (billingRequiresTreatment && value.depositTreatment === "pending_review") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["depositTreatment"], message: "Deposit treatment must be resolved when cancelling or charging a cancellation fee" });
  }
}

export const CANCELLATION_FEE_POLICY = { minPercent: 10, maxPercent: 15 } as const;

export function cancellationFeeBounds(contractAmount: number, conformeSigned: boolean): { minimum: number; maximum: number } {
  if (!conformeSigned || contractAmount <= 0) return { minimum: 0, maximum: 0 };
  return {
    minimum: Math.round((contractAmount * CANCELLATION_FEE_POLICY.minPercent) / 100),
    maximum: Math.round((contractAmount * CANCELLATION_FEE_POLICY.maxPercent) / 100),
  };
}

export const eventDecisionSchema = eventDecisionFields.superRefine(refineEventDecision);
export type EventDecisionInput = z.infer<typeof eventDecisionSchema>;

export const resolveVenueConfirmationSchema = z.object({
  outcome: z.enum(["confirmed", "unavailable"]),
  note: z.string().trim().max(1000).default(""),
});
export type ResolveVenueConfirmationInput = z.input<typeof resolveVenueConfirmationSchema>;

export const recordEventDecisionSchema = eventDecisionFields
  .extend({
    impactReviewAcknowledged: z.literal(true, { message: "Confirm the coordinator, supplier, and billing impact review before recording this decision" }),
  })
  .superRefine(refineEventDecision);
export type RecordEventDecisionInput = z.infer<typeof recordEventDecisionSchema>;



export const INQUIRY_CLIENT_CATEGORIES = ["Corporate", "Government", "Individual", "Organization"] as const;
export type InquiryClientCategory = (typeof INQUIRY_CLIENT_CATEGORIES)[number];

export const inquiryClientCategorySchema = z
  .string()
  .trim()
  .pipe(z.enum(INQUIRY_CLIENT_CATEGORIES));

export const INQUIRY_SEATING_ARRANGEMENTS = ["Theatre rows", "Banquet rounds", "Cocktail standing", "Classroom", "Boardroom or U-shape", "No preference"] as const;
export const INQUIRY_STAGE_POSITIONS = ["Centre", "Left", "Right", "No stage", "Not sure"] as const;

export const createPrismInquirySchema = privacyConsentSchema.merge(inquiryStructuredDetailsSchema).extend({
  clientName: nonEmptyStringSchema,
  companyName: optionalTrimmedStringSchema,
  email: z.string().trim().email(),
  eventName: nonEmptyStringSchema,
  eventType: optionalTrimmedStringSchema,
  eventDate: isoDateStringSchema,
  clientType: inquiryClientCategorySchema,
  source: z.enum([
    "P.R.I.S.M Website",
    "PMCM Facebook",
    "BNI Referral",
    "Colleague or Friend",
    "Attended a PMCM Event",
    "Other",
  ]),
  channel: optionalTrimmedStringSchema,
  referralDetails: optionalTrimmedStringSchema,
  message: z.string().trim().max(4_000).default(""),
  seatingArrangement: z.enum(INQUIRY_SEATING_ARRANGEMENTS).optional(),
  stagePosition: z.enum(INQUIRY_STAGE_POSITIONS).optional(),
  setupNotes: z.string().trim().max(500).optional(),
});
export type CreatePrismInquiryInput = z.infer<typeof createPrismInquirySchema>;

export const logInquiryOnBehalfSchema = z.object({
  clientName: nonEmptyStringSchema,
  companyName: optionalTrimmedStringSchema,
  email: z.string().trim().email(),
  eventName: nonEmptyStringSchema,
  eventType: optionalTrimmedStringSchema,
  eventDate: isoDateStringSchema,
  clientType: inquiryClientCategorySchema.optional(),
  source: createPrismInquirySchema.shape.source.optional(),
  channel: optionalTrimmedStringSchema,
  referralDetails: optionalTrimmedStringSchema,
  message: optionalTrimmedStringSchema,
});
export type LogInquiryOnBehalfInput = z.infer<typeof logInquiryOnBehalfSchema>;


export const INQUIRY_EDIT_WINDOW_HOURS = 24;
export const INQUIRY_DRAFT_REMINDER_HOURS = 24;
export const INQUIRY_DRAFT_RETENTION_DAYS = 30;
export const inquiryAccessTokenSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{32,64}$/, "This link is not valid");

export const saveInquiryDraftSchema = z.object({
  privacyConsentAccepted: z.literal(true),
  email: z.string().trim().email().optional(),
  payload: z.record(z.string().max(60), z.union([z.string().max(2_000), z.boolean()]))
    .refine((payload) => Object.keys(payload).length <= 40, "Too many draft fields"),
}).strict();
export type SaveInquiryDraftInput = z.infer<typeof saveInquiryDraftSchema>;

export interface PrismInquiryDraft {
  payload: Record<string, string | boolean>;
  updatedAt: string;
}

export const editPublicInquirySchema = createPrismInquirySchema.pick({
  eventName: true, eventType: true, eventDate: true, message: true, seatingArrangement: true, stagePosition: true, setupNotes: true,
}).partial().strict();
export type EditPublicInquiryInput = z.infer<typeof editPublicInquirySchema>;

export interface PrismPublicInquiryEdit {
  eventName: string;
  eventType: string;
  eventDate: string;
  message: string;
  seatingArrangement: string | null;
  stagePosition: string | null;
  setupNotes: string | null;
  editableUntil: string;
}

const inquiryFullDetailsSchema = createPrismInquirySchema.pick({
  clientName: true,
  email: true,
  eventName: true,
  eventDate: true,
  clientType: true,
  source: true,
}).extend({ message: nonEmptyStringSchema });

export function inquiryPendingFullDetails(inquiry: {
  clientName: string;
  email: string;
  eventName: string;
  eventDate: string;
  clientType: string;
  source: string;
  message: string;
}): boolean {
  return !inquiryFullDetailsSchema.safeParse(inquiry).success;
}

export const mergeInquirySchema = z.object({
  sourceInquiryId: nonEmptyStringSchema,
  reason: nonEmptyStringSchema,
});
export type MergeInquiryInput = z.infer<typeof mergeInquirySchema>;

export const updateInquiryCompanyNameSchema = z.object({
  companyName: z.string().trim().min(1).max(200),
  reason: nonEmptyStringSchema,
});
export type UpdateInquiryCompanyNameInput = z.infer<typeof updateInquiryCompanyNameSchema>;

export const INQUIRY_INTAKE_PATHS = ["standard", "bidding"] as const;
export const INQUIRY_BID_STATUSES = ["preparing", "submitted", "won", "lost"] as const;
export const setInquiryIntakePathSchema = z.object({
  intakePath: z.enum(INQUIRY_INTAKE_PATHS),
  bidStatus: z.enum(INQUIRY_BID_STATUSES).optional(),
  bidDueAt: isoDateStringSchema.optional(),
}).superRefine((value, ctx) => {
  if (value.intakePath === "bidding" && !value.bidStatus) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bidStatus"], message: "A bid needs a status" });
});
export type SetInquiryIntakePathInput = z.infer<typeof setInquiryIntakePathSchema>;

export interface PrismCompanyNameChange {
  id: string;
  inquiryId: string;
  fromName: string;
  toName: string;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export const updateInquiryStatusSchema = z.object({
  status: z.enum(["new", "accepted", "pending", "declined"]),
  declineReason: z
    .enum(["Date Unavailable", "Outside Service Scope", "Budget Too Low", "Prior Issue", "Other"])
    .optional(),
  declineReasonDetail: z.string().trim().max(300).optional(),
}).superRefine((value, ctx) => {
  if (value.declineReason === "Other" && !value.declineReasonDetail?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Say why when the reason is Other", path: ["declineReasonDetail"] });
  }
});

export function storedInquiryDeclineReason(input: { declineReason?: string; declineReasonDetail?: string }): string | null {
  if (!input.declineReason) return null;
  const detail = input.declineReasonDetail?.trim();
  return input.declineReason === "Other" && detail ? `Other: ${detail}` : input.declineReason;
}
export type UpdateInquiryStatusInput = z.infer<typeof updateInquiryStatusSchema>;

export const uploadConformeSchema = z.object({
  type: optionalTrimmedStringSchema,
  fileName: z
    .string()
    .trim()
    .min(1)
    .regex(/\.pdf$/i, "fileName must have a .pdf extension"),
  mimeType: optionalTrimmedStringSchema,
  sizeBytes: z.number().int().nonnegative().optional(),
  storageObjectId: optionalTrimmedStringSchema,
});
export type UploadConformeInput = z.infer<typeof uploadConformeSchema>;

export const BRIEFING_VENUE_TYPES = ["Hotel ballroom", "Function hall", "Convention center", "Restaurant", "Garden or outdoor", "Beach or resort", "Corporate office", "School or campus", "Other"] as const;
export const briefingVenueTypeSchema = z.enum(BRIEFING_VENUE_TYPES);
export type BriefingVenueType = z.infer<typeof briefingVenueTypeSchema>;

export const submitBriefingSchema = z.object({
  venue: nonEmptyStringSchema,
  venueType: briefingVenueTypeSchema.optional(),
  guestCount: z.number().int().min(1),
  budgetRange: nonEmptyStringSchema,
  serviceRequirements: z.array(z.string()),
  notes: nonEmptyStringSchema,
  confirmedDate: isoDateStringSchema.optional(),
  confirmedStartTime: optionalTrimmedStringSchema,
  confirmedEndTime: optionalTrimmedStringSchema,
  program: z.array(z.object({ time: optionalTrimmedStringSchema, activity: nonEmptyStringSchema })).optional().default([]),
  moodAndStyling: optionalTrimmedStringSchema,
  stylingBudget: z.number().int().nonnegative().optional(),
});
type ParsedSubmitBriefingInput = z.infer<typeof submitBriefingSchema>;
export type SubmitBriefingInput = Omit<ParsedSubmitBriefingInput, "program"> & { program?: ParsedSubmitBriefingInput["program"] };

export const archiveSearchFiltersSchema = z.object({
  venue: optionalTrimmedStringSchema,
  eventType: optionalTrimmedStringSchema,
  eventName: optionalTrimmedStringSchema,
  clientName: optionalTrimmedStringSchema,
  month: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^\d{4}-\d{2}$/.test(value), "month must be YYYY-MM"),
});
export type ArchiveSearchFilters = z.infer<typeof archiveSearchFiltersSchema>;

export const wrapUpModeSchema = z.enum(["full", "quick"]);
export type WrapUpMode = z.infer<typeof wrapUpModeSchema>;

export const WRAP_UP_WINDOW_HOURS = 5 * 24;

export const wrapUpSectionSchema = z.object({
  status: z.enum(["pending", "complete", "blocked"]).default("pending"),
  evidence: z.string().trim().max(4000).default(""),
  completedAt: z.string().datetime({ offset: true }).nullable().default(null),
});

export const wrapUpBillingDraftItemSchema = z.object({
  label: z.string().trim().min(1).max(200),
  amount: z.number().int().min(0).max(2147483647),
  note: z.string().trim().max(500).default(""),
});
export const wrapUpBillingDraftSectionSchema = wrapUpSectionSchema.extend({
  items: z.array(wrapUpBillingDraftItemSchema).max(20).default([]),
});

export const startEventWrapUpSchema = z.object({ mode: wrapUpModeSchema.default("full") });
export type StartEventWrapUpInput = z.infer<typeof startEventWrapUpSchema>;

export const updateEventWrapUpSchema = z.object({
  mode: wrapUpModeSchema.optional(),
  requiredItems: z.record(z.string(), z.boolean()).optional(),
  sections: z.object({
    issues: wrapUpSectionSchema.optional(),
    feedback: wrapUpSectionSchema.optional(),
    supplierEgress: wrapUpSectionSchema.optional(),
    billingDraft: wrapUpBillingDraftSectionSchema.optional(),
  }).strict().optional(),
  clientAcknowledged: z.boolean().optional(),
  clientAcknowledgementNote: z.string().trim().max(2000).optional(),
});
export type UpdateEventWrapUpInput = z.infer<typeof updateEventWrapUpSchema>;

export const recordLogisticsCompletionSchema = z.object({
  assetReturnsVerified: z.literal(true),
  completionSummary: z.string().trim().min(1).max(2000),
  privateNotes: z.string().trim().max(4000).default(""),
  correctionReason: z.string().trim().min(1).max(500).optional(),
});
export type RecordLogisticsCompletionInput = z.infer<typeof recordLogisticsCompletionSchema>;

export const archiveComparisonQuerySchema = z.object({
  eventIds: z
    .string()
    .trim()
    .transform((value) => value.split(",").map((id) => id.trim()).filter(Boolean))
    .pipe(
      z
        .array(z.string().min(1))
        .min(2, "Select at least two archived events to compare")
        .max(4, "Compare at most four archived events")
        .refine((ids) => new Set(ids).size === ids.length, "Compared events must be distinct"),
    ),
});
export type ArchiveComparisonQuery = z.infer<typeof archiveComparisonQuerySchema>;
export const eventPrivacySchema = z.enum(["private", "public"]);
export type PrismEventPrivacy = z.infer<typeof eventPrivacySchema>;
export const setEventPrivacySchema = z.object({ privacy: eventPrivacySchema });
export type SetEventPrivacyInput = z.infer<typeof setEventPrivacySchema>;

export const setEventCoverSchema = z.object({ objectId: z.string().trim().min(1).max(200).nullable() }).strict();
export type SetEventCoverInput = z.infer<typeof setEventCoverSchema>;

export const EVENT_MODULES = ["floorplans", "games", "venue_scouting", "accreditation", "logistics", "client_owned_suppliers"] as const;
export type EventModule = (typeof EVENT_MODULES)[number];
export const EVENT_MODULE_LABELS: Record<EventModule, string> = {
  floorplans: "Floor plans",
  games: "In-event games",
  venue_scouting: "Venue scouting",
  accreditation: "Accreditation documents",
  logistics: "Logistics bookings",
  client_owned_suppliers: "Client-owned suppliers",
};
export const setEventModulesSchema = z.object({
  disabledModules: z.array(z.enum(EVENT_MODULES)).max(EVENT_MODULES.length).refine((modules) => new Set(modules).size === modules.length, "Each module is listed once"),
}).strict();
export type SetEventModulesInput = z.infer<typeof setEventModulesSchema>;

export function isEventModuleEnabled(event: { disabledModules?: readonly string[] | null } | null | undefined, module: EventModule): boolean {
  return !(event?.disabledModules ?? []).includes(module);
}

export const setClientEventDayViewSchema = z.object({
  enabled: z.boolean(),
});
export type SetClientEventDayViewInput = z.infer<typeof setClientEventDayViewSchema>;

export const submitClientOcularVisitSchema = z.object({
  clientNote: optionalTrimmedStringSchema,
});
export type SubmitClientOcularVisitInput = z.infer<typeof submitClientOcularVisitSchema>;

export const scheduleOcularVisitSchema = z.object({
  scheduledAt: z.string().datetime({ offset: true }),
  note: optionalTrimmedStringSchema,
});
export type ScheduleOcularVisitInput = z.infer<typeof scheduleOcularVisitSchema>;

export const waiveOcularVisitSchema = z.object({
  reason: nonEmptyStringSchema,
});
export type WaiveOcularVisitInput = z.infer<typeof waiveOcularVisitSchema>;

export const grantSecondaryClientAccessSchema = z.object({
  userId: nonEmptyStringSchema,
});
export type GrantSecondaryClientAccessInput = z.infer<typeof grantSecondaryClientAccessSchema>;


