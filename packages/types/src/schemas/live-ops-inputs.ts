import { z } from "zod";
import { isoDateStringSchema, nonEmptyStringSchema, optionalTrimmedStringSchema } from "./common.js";
import { coordinatorRoleSchema } from "./coordinator-roles.js";
/* ── Live ops ─────────────────────────────────────────────────── */

export const createEventScheduleDaySchema = z.object({
  dayDate: isoDateStringSchema,
  label: optionalTrimmedStringSchema,
});
export type CreateEventScheduleDayInput = z.infer<typeof createEventScheduleDaySchema>;

export const createEventScheduleSegmentSchema = z.object({
  title: nonEmptyStringSchema,
  plannedStartAt: z.string().datetime({ offset: true }),
  plannedEndAt: z.string().datetime({ offset: true }),
  ownerRole: coordinatorRoleSchema,
  location: optionalTrimmedStringSchema,
  sequence: z.number().int().min(0).optional(),
}).refine((value) => new Date(value.plannedEndAt).getTime() > new Date(value.plannedStartAt).getTime(), {
  message: "plannedEndAt must be after plannedStartAt",
  path: ["plannedEndAt"],
});
export type CreateEventScheduleSegmentInput = z.infer<typeof createEventScheduleSegmentSchema>;

export const updateEventScheduleSegmentStatusSchema = z.object({
  action: z.enum(["start", "stop", "skip"]),
});
export type UpdateEventScheduleSegmentStatusInput = z.infer<typeof updateEventScheduleSegmentStatusSchema>;

export const createEventOperatorDesignationSchema = z.object({
  coordinatorId: nonEmptyStringSchema,
});
export type CreateEventOperatorDesignationInput = z.infer<typeof createEventOperatorDesignationSchema>;

export const createEventHandoffSchema = z.object({
  dayId: nonEmptyStringSchema,
  role: coordinatorRoleSchema,
  fromAssignmentId: nonEmptyStringSchema,
  toAssignmentId: nonEmptyStringSchema,
  outstandingItems: z.array(nonEmptyStringSchema).max(100).default([]),
  handedOffAt: z.string().datetime({ offset: true }).optional(),
}).refine((value) => value.fromAssignmentId !== value.toAssignmentId, {
  message: "A handoff must transfer to a different coordinator assignment",
  path: ["toAssignmentId"],
});
export type CreateEventHandoffInput = z.infer<typeof createEventHandoffSchema>;

export const createEventEodReportSchema = z.object({
  dayId: nonEmptyStringSchema,
  progress: z.array(nonEmptyStringSchema).max(100).default([]),
  issues: z.array(nonEmptyStringSchema).max(100).default([]),
  risksForTomorrow: z.array(nonEmptyStringSchema).max(100).default([]),
  submittedAt: z.string().datetime({ offset: true }).optional(),
}).refine((value) => value.progress.length + value.issues.length + value.risksForTomorrow.length > 0, {
  message: "Add at least one progress item, issue, or risk for tomorrow",
});
export type CreateEventEodReportInput = z.infer<typeof createEventEodReportSchema>;

export const createEventEodReplySchema = z.object({
  body: nonEmptyStringSchema,
});
export type CreateEventEodReplyInput = z.infer<typeof createEventEodReplySchema>;

/** PMCM-only: flag or clear incomplete tasks named in an end-of-day report. */
export const setEventEodIncompleteTasksSchema = z.object({
  flagged: z.boolean(),
});
export type SetEventEodIncompleteTasksInput = z.infer<typeof setEventEodIncompleteTasksSchema>;

export const createEventDayTaskSchema = z.object({
  title: nonEmptyStringSchema,
  assignedRole: coordinatorRoleSchema.optional(),
  ownerName: optionalTrimmedStringSchema,
  priority: optionalTrimmedStringSchema,
  notes: optionalTrimmedStringSchema,
  dueAt: optionalTrimmedStringSchema,
  slaDueAt: optionalTrimmedStringSchema,
});
export type CreateEventDayTaskInput = z.infer<typeof createEventDayTaskSchema>;

export const updateEventDayTaskSchema = z.object({
  status: optionalTrimmedStringSchema,
  notes: optionalTrimmedStringSchema,
  ownerName: optionalTrimmedStringSchema,
  slaDueAt: optionalTrimmedStringSchema,
});
export type UpdateEventDayTaskInput = z.infer<typeof updateEventDayTaskSchema>;

export const blockEventDayTaskSchema = z.object({
  reason: nonEmptyStringSchema.max(500),
});
export type BlockEventDayTaskInput = z.infer<typeof blockEventDayTaskSchema>;

export const createEventTaskReassignmentSchema = z.object({
  toOwnerRole: coordinatorRoleSchema,
  toOwnerName: optionalTrimmedStringSchema,
  reason: nonEmptyStringSchema,
});
export type CreateEventTaskReassignmentInput = z.infer<typeof createEventTaskReassignmentSchema>;

export const decideEventTaskReassignmentSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: optionalTrimmedStringSchema,
}).superRefine((value, context) => {
  if (value.decision === "rejected" && !value.reason?.trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["reason"], message: "A rejection reason is required" });
  }
});
export type DecideEventTaskReassignmentInput = z.infer<typeof decideEventTaskReassignmentSchema>;

export const updateCoordinatorAttendanceSchema = z.object({
  status: nonEmptyStringSchema,
  notes: optionalTrimmedStringSchema,
});
export type UpdateCoordinatorAttendanceInput = z.infer<typeof updateCoordinatorAttendanceSchema>;

/* Issue reporting and live supplier-status verification. */

export const createUrgentIssueSchema = z.object({
  title: nonEmptyStringSchema,
  description: optionalTrimmedStringSchema,
  severity: optionalTrimmedStringSchema,
  affectedArea: optionalTrimmedStringSchema,
  ownerRole: optionalTrimmedStringSchema,
  ownerName: optionalTrimmedStringSchema,
  slaDueAt: optionalTrimmedStringSchema,
});
export type CreateUrgentIssueInput = z.infer<typeof createUrgentIssueSchema>;

export const updateUrgentIssueSchema = z.object({
  status: optionalTrimmedStringSchema,
  affectedArea: optionalTrimmedStringSchema,
  ownerRole: optionalTrimmedStringSchema,
  ownerName: optionalTrimmedStringSchema,
  resolution: optionalTrimmedStringSchema,
  slaDueAt: optionalTrimmedStringSchema,
}).superRefine((value, ctx) => {
  // UAT 10.3: every issue is resolved with a note saying what was done.
  if (value.status === "resolved" && !value.resolution?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Add a resolution note before resolving the issue", path: ["resolution"] });
  }
});
export type UpdateUrgentIssueInput = z.infer<typeof updateUrgentIssueSchema>;

const escalateLiveOpsRecordFieldsSchema = z.object({
  escalationLevel: optionalTrimmedStringSchema,
  notes: optionalTrimmedStringSchema,
  ownerRole: optionalTrimmedStringSchema,
  ownerName: optionalTrimmedStringSchema,
});
export const escalateLiveOpsRecordSchema = escalateLiveOpsRecordFieldsSchema;
export type EscalateLiveOpsInput = z.infer<typeof escalateLiveOpsRecordSchema>;

export const escalateEventDayTaskSchema = escalateLiveOpsRecordFieldsSchema.extend({
  ownerRole: coordinatorRoleSchema.optional(),
});
export type EscalateEventDayTaskInput = z.infer<typeof escalateEventDayTaskSchema>;

export const verifySupplierStatusSchema = z.object({
  verificationStatus: z.enum(["verified", "disputed"]),
  notes: optionalTrimmedStringSchema,
});
export type VerifySupplierStatusInput = z.infer<typeof verifySupplierStatusSchema>;

/** On-site report of a supplier's event-day status by the ingress coordinator, a designated operator or PMCM. */
export const reportSupplierSiteStatusSchema = z.object({
  status: z.enum(["arrived", "set_up_ready", "done_leaving"]),
  notes: optionalTrimmedStringSchema,
});
export type ReportSupplierSiteStatusInput = z.infer<typeof reportSupplierSiteStatusSchema>;

/** UAT 10.4: an asset returned or a venue area cleared at egress. */
export const CLEARANCE_LOG_STATUSES = {
  asset_return: ["returned", "missing", "damaged"],
  venue_clearance: ["cleared", "needs_follow_up"],
} as const;
export const logEventClearanceSchema = z.object({
  kind: z.enum(["asset_return", "venue_clearance"]),
  item: z.string().trim().min(1, "Name the item or area").max(160),
  belongsTo: z.string().trim().max(120).optional(),
  status: z.enum(["returned", "missing", "damaged", "cleared", "needs_follow_up"]),
  notes: z.string().trim().max(500).optional(),
}).superRefine((value, ctx) => {
  if (!(CLEARANCE_LOG_STATUSES[value.kind] as readonly string[]).includes(value.status)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "That status does not apply to this kind of entry", path: ["status"] });
  }
});
export type LogEventClearanceInput = z.infer<typeof logEventClearanceSchema>;
