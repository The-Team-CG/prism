import { z } from "zod";
import {
  nonEmptyStringSchema,
  optionalTrimmedStringSchema,
  privacyConsentSchema,
} from "./common.js";
/* Guest check-in and feedback. */

export const createGuestCheckInSchema = z.discriminatedUnion("checkInMode", [
  privacyConsentSchema.extend({
    idempotencyKey: z.string().uuid(),
    checkInMode: z.literal("name_search"),
    guestName: nonEmptyStringSchema,
  }).strict(),
  privacyConsentSchema.extend({
    idempotencyKey: z.string().uuid(),
    checkInMode: z.literal("headcount"),
  }).strict(),
]);
export type CreateGuestCheckInInput = z.infer<typeof createGuestCheckInSchema>;

export const guestCheckInReceiptSchema = z.object({
  accepted: z.literal(true),
}).strict();
export type GuestCheckInReceipt = z.infer<typeof guestCheckInReceiptSchema>;

export const guestPrivacyClassificationSchema = z.enum(["private", "public", "unclassified"]);
export type GuestPrivacyClassification = z.infer<typeof guestPrivacyClassificationSchema>;

export const updateGuestPrivacyClassificationSchema = z.object({
  classification: guestPrivacyClassificationSchema,
}).strict();
export type UpdateGuestPrivacyClassificationInput = z.infer<typeof updateGuestPrivacyClassificationSchema>;

/** Roster source stamped on walk-ins added by registration staff on the day; imports may not reuse it. */
export const GUEST_WALK_IN_ROSTER_SOURCE = "coordinator-walk-in";
/** Roster sources created by guest self-review. */
export const GUEST_REVIEW_ROSTER_SOURCES = ["guest-review", "guest-review-headcount"] as const;
/** Roster rows from these sources need PMCM verification before they can be checked in. */
export const GUEST_VERIFICATION_REQUIRED_ROSTER_SOURCES: readonly string[] = [GUEST_WALK_IN_ROSTER_SOURCE, ...GUEST_REVIEW_ROSTER_SOURCES];

/** Event-scoped registration-staff walk-in input. The server fixes walk-in and verification state. */
export const coordinatorWalkInCheckInSchema = z.object({
  guestName: nonEmptyStringSchema,
  privacyConsentAccepted: z.literal(true),
});
export type CoordinatorWalkInCheckInInput = z.infer<typeof coordinatorWalkInCheckInSchema>;

export const createGuestFeedbackSchema = privacyConsentSchema.extend({
  guestName: nonEmptyStringSchema,
  rating: z.number().int().min(1).max(5),
  comment: optionalTrimmedStringSchema,
  /** New-SEC3: ids returned by the guest feedback media upload, which checked the bytes before storing them. */
  photoObjectId: nonEmptyStringSchema.optional(),
  videoObjectId: nonEmptyStringSchema.optional(),
});
export type CreateGuestFeedbackInput = z.infer<typeof createGuestFeedbackSchema>;

export const moderateGuestFeedbackSchema = z.object({
  action: z.enum(["approve", "reject", "hide"]),
  reason: optionalTrimmedStringSchema,
}).superRefine((value, ctx) => {
  if (value.action !== "approve" && !value.reason?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A reason is required for rejected or hidden feedback", path: ["reason"] });
  }
});
export type ModerateGuestFeedbackInput = z.infer<typeof moderateGuestFeedbackSchema>;

export const withdrawGuestFeedbackConsentSchema = z.object({
  withdrawPrivacyConsent: z.boolean().optional(),
  withdrawMarketingConsent: z.boolean().optional(),
}).refine((value) => value.withdrawPrivacyConsent || value.withdrawMarketingConsent, {
  message: "Select at least one consent to withdraw",
});
export type WithdrawGuestFeedbackConsentInput = z.infer<typeof withdrawGuestFeedbackConsentSchema>;

/* ── Registration platform (PMCM) ─────────────────────────────── */

export const prismRegistrationPlatformTypeSchema = z.enum(["xperto", "clickpass", "custom", "none"]);
export const prismRegistrationPlatformStatusSchema = z.enum([
  "not_started",
  "configuring",
  "live",
  "closed",
]);

export const createRegistrationPlatformSchema = z.object({
  platformType: prismRegistrationPlatformTypeSchema,
  supplierId: optionalTrimmedStringSchema,
  expectedPaxMin: z.number().int().min(0).optional(),
  expectedPaxMax: z.number().int().min(0).optional(),
  setupNotes: optionalTrimmedStringSchema,
});
export type CreateRegistrationPlatformInput = z.infer<typeof createRegistrationPlatformSchema>;

export const updateRegistrationPlatformSchema = z.object({
  platformType: prismRegistrationPlatformTypeSchema.optional(),
  supplierId: optionalTrimmedStringSchema,
  expectedPaxMin: z.number().int().min(0).optional(),
  expectedPaxMax: z.number().int().min(0).optional(),
  status: prismRegistrationPlatformStatusSchema.optional(),
  setupNotes: optionalTrimmedStringSchema,
});
export type UpdateRegistrationPlatformInput = z.infer<typeof updateRegistrationPlatformSchema>;

/** PMCM setup confirmation sub-ticket: request setup from the Registration & Kiosks supplier, then confirm it. */
export const updateRegistrationPlatformSetupSchema = z.object({
  action: z.enum(["request", "confirm"]),
});
export type UpdateRegistrationPlatformSetupInput = z.infer<typeof updateRegistrationPlatformSetupSchema>;

export const importHeadcountSchema = z.object({
  headcountSource: nonEmptyStringSchema,
  importedHeadcount: z.number().int().min(0),
  importedFileName: optionalTrimmedStringSchema,
});
export type ImportHeadcountInput = z.infer<typeof importHeadcountSchema>;

export const recordActualEventEndSchema = z.object({
  actualEndedAt: z.string().datetime({ offset: true }),
  correctionReason: optionalTrimmedStringSchema,
});
export type RecordActualEventEndInput = z.infer<typeof recordActualEventEndSchema>;

/** A guest's reply. Seating refuses declined guests; a roster row without one is pending. */
export const guestRosterRsvpSchema = z.enum(["confirmed", "pending", "declined"]);
export type GuestRosterRsvp = z.infer<typeof guestRosterRsvpSchema>;

export const importGuestRosterSchema = z.object({
  source: nonEmptyStringSchema,
  rows: z.array(z.object({
    sourceKey: nonEmptyStringSchema,
    guestName: nonEmptyStringSchema,
    email: optionalTrimmedStringSchema,
    phone: optionalTrimmedStringSchema,
    company: optionalTrimmedStringSchema,
    category: optionalTrimmedStringSchema,
    table: optionalTrimmedStringSchema,
    eligibility: z.enum(["eligible", "ineligible"]).optional(),
    /** Left out, a re-import keeps the RSVP already recorded. */
    rsvp: guestRosterRsvpSchema.optional(),
    /** Left out, a re-import keeps the dietary needs already recorded. */
    dietary: optionalTrimmedStringSchema,
  })).min(1).max(1000),
});
export type ImportGuestRosterInput = z.infer<typeof importGuestRosterSchema>;

/** Walk-in policy vocabulary: closed rejects all walk-ins; open permits them;
 * threshold permits them while checked-in attendance is below the threshold. */
export const walkInPolicySchema = z.enum(["closed", "open", "threshold"]);
export type WalkInPolicy = z.infer<typeof walkInPolicySchema>;

export const updateWalkInPolicySchema = z.object({
  policy: walkInPolicySchema,
  threshold: z.number().int().min(1).optional(),
}).superRefine((value, ctx) => {
  if (value.policy === "threshold" && value.threshold === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["threshold"], message: "A threshold is required when walk-ins use threshold policy" });
  }
});
export type UpdateWalkInPolicyInput = z.infer<typeof updateWalkInPolicySchema>;

export const guestRosterSearchSchema = z.object({
  query: optionalTrimmedStringSchema,
  namePrefix: optionalTrimmedStringSchema,
  eligibility: z.enum(["eligible", "ineligible"]).optional(),
  checkedIn: z.boolean().optional(),
  reviewQueue: z.boolean().optional(),
});
export type GuestRosterSearchInput = z.infer<typeof guestRosterSearchSchema>;

export const updateGuestVerificationSchema = z.object({
  status: z.enum(["pending", "verified", "rejected"]),
});
export type UpdateGuestVerificationInput = z.infer<typeof updateGuestVerificationSchema>;

/** FR-39 / FR-95 QR check-in: the pass carries a random token only; staff scan it at the registration desk. */
export const guestQrCheckInSchema = z.object({
  // The pass shows its code in groups of four; staff type it as shown, so spaces inside it are not part of the code.
  token: z.string().transform((value) => value.replace(/\s+/g, "")).pipe(z.string().regex(/^[A-Za-z0-9_-]{32,64}$/, "This is not a P.R.I.S.M guest pass")),
}).strict();
export type GuestQrCheckInInput = z.infer<typeof guestQrCheckInSchema>;

export interface PrismGuestQrPass {
  rosterEntryId: string;
  guestName: string;
  email: string;
  token: string;
  checkedInAt: string | null;
}

/** The text a guest pass QR encodes. Staff scanners accept this or the bare token. */
export const GUEST_QR_PASS_PREFIX = "prism-pass:";

export function guestQrPassToken(scanned: string): string {
  const value = scanned.trim();
  if (value.startsWith(GUEST_QR_PASS_PREFIX)) return value.slice(GUEST_QR_PASS_PREFIX.length);
  const fromLink = /\/pass\/([A-Za-z0-9_-]{32,64})(?:[/?#]|$)/.exec(value);
  // A code typed from the pass keeps the spaces it is grouped with; they are not part of it.
  return fromLink?.[1] ?? value.replace(/\s+/g, "");
}
