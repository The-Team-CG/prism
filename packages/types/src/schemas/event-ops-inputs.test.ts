import { describe, expect, it } from "vitest";
import { acknowledgePrivacyNoticeSchema, requestApprovalSchema } from "./auth-inputs.js";
import { PRISM_PRIVACY_NOTICE_VERSION } from "../privacy.js";
import { createFileRequirementSchema, updateFileRequirementSchema, reviewRequirementFileSchema } from "./file-requirement-inputs.js";
import { decisionLogQuerySchema, pmcmCommandInboxQuerySchema } from "./read-model-inputs.js";

const scene = { format: "pascal-v1", pascalVersion: "1.1.6", nodes: { site_a: { id: "site_a", type: "site", parentId: null, polygon: { type: "polygon", points: [] } } }, rootNodeIds: ["site_a"] };
import { blockEventDayTaskSchema } from "./live-ops-inputs.js";
import { guestQrCheckInSchema, guestQrPassToken } from "./operations-guest-inputs.js";
import { inquiryPendingFullDetails, logInquiryOnBehalfSchema } from "./event-lifecycle-inputs.js";
import {
  createPrismInquirySchema,
  createGuestFeedbackSchema,
  createGuestCheckInSchema,
  guestRosterSearchSchema,
  importGuestRosterSchema,
  guestCheckInReceiptSchema,
  guestPrivacyClassificationSchema,
  updateGuestPrivacyClassificationSchema,
  coordinatorWalkInCheckInSchema,
  moderateGuestFeedbackSchema,
  withdrawGuestFeedbackConsentSchema,
  createSupplierApplicationSchema,
  createSupplierSchema,
  createSupplierReviewSchema,
  createSupplierReliabilityNoteSchema,
  promoteSupplierSchema,
  reviewEventProposalSchema,
  archiveSearchFiltersSchema,
  reviewSupplierApplicationSchema,
  updateSupplierEventStatusSchema,
  submitSupplierQuoteSchema,
  updateInquiryStatusSchema,
  mergeInquirySchema,
  createUrgentIssueSchema,
  updateUrgentIssueSchema,
  escalateLiveOpsRecordSchema,
  escalateEventDayTaskSchema,
  replaceCoordinatorAssignmentSchema,
  createCoordinatorAssignmentSchema,
  coordinatorAssignmentAcknowledgementSchema,
  withdrawCoordinatorAssignmentSchema,
  createCoordinatorAvailabilitySchema,
  createCoordinatorCoverageRequirementSchema,
  updateCoordinatorAttendanceSchema,
  verifySupplierStatusSchema,
  COORDINATOR_ROLES,
  supplierCapacityRatingSchema,
  updateSupplierSchema,
  createTemplateSchema,
  riskSeverityFromRatings,
  createComplianceRiskSchema,
  isEmergencyCoordinatorWithdrawal,
  canonicalCoordinatorRole,
  coordinatorRoleLabel,
  coordinatorRoleSchema,
  coordinatorSuggestionsQuerySchema,
  createEventDayTaskSchema,
  createEventHandoffSchema,
  createEventScheduleSegmentSchema,
  createEventEodReportSchema,
  createEventTaskReassignmentSchema,
  createFloorPlanDraftSchema,
  createFloorPlanPreferenceSchema,
  createPrivacyLegalHoldSchema,
  releasePrivacyLegalHoldSchema,
  createRegistrationPlatformSchema,
  updateRegistrationPlatformSchema,
  registerLifecycleDocumentSchema,
  importHeadcountSchema,
  submitBriefingSchema,
  uploadConformeSchema,
  submitClientOcularVisitSchema,
  scheduleOcularVisitSchema,
  waiveOcularVisitSchema,
  grantSecondaryClientAccessSchema,
  parseContract,
  PrismContractError,
} from "./index.js";

describe("event-day task block contract", () => {
  it("trims the reason and requires one to 500 characters", () => {
    expect(blockEventDayTaskSchema.parse({ reason: "  Venue power map missing  " })).toEqual({ reason: "Venue power map missing" });
    expect(blockEventDayTaskSchema.safeParse({ reason: "   " }).success).toBe(false);
    expect(blockEventDayTaskSchema.safeParse({ reason: "x".repeat(500) }).success).toBe(true);
    expect(blockEventDayTaskSchema.safeParse({ reason: "x".repeat(501) }).success).toBe(false);
    expect(blockEventDayTaskSchema.safeParse({}).success).toBe(false);
  });
});

describe("privacy legal hold contracts", () => {
  it("requires a supported identity and reason while allowing optional event scope", () => {
    expect(createPrivacyLegalHoldSchema.safeParse({
      subjectType: "client", subjectEmail: "ana@example.test", reason: "Preserve records",
    }).success).toBe(true);
    expect(createPrivacyLegalHoldSchema.safeParse({
      subjectType: "supplier", reason: "Preserve records",
    }).success).toBe(false);
    expect(createPrivacyLegalHoldSchema.safeParse({
      subjectType: "guest", subjectName: "Ana Reyes", reason: "Preserve records",
    }).success).toBe(true);
    expect(createPrivacyLegalHoldSchema.safeParse({
      subjectType: "guest", reason: "Preserve records",
    }).success).toBe(false);
    expect(createPrivacyLegalHoldSchema.safeParse({
      subjectType: "account", subjectEmail: "ana@example.test", reason: "Preserve records",
    }).success).toBe(false);
    expect(releasePrivacyLegalHoldSchema.safeParse({ reason: "Counsel confirmed release" }).success).toBe(true);
    expect(releasePrivacyLegalHoldSchema.safeParse({ reason: "  " }).success).toBe(false);
  });
});

describe("supplier capacity rating contract", () => {
  it("takes small, medium or large on create and update, lets update clear it with null, and rejects other sizes", () => {
    expect(["small", "medium", "large"].every((rating) => supplierCapacityRatingSchema.safeParse(rating).success)).toBe(true);
    expect(createSupplierSchema.safeParse({ categoryId: "cat_1", name: "Acme", capacityRating: "large" }).success).toBe(true);
    expect(updateSupplierSchema.safeParse({ capacityRating: null }).success).toBe(true);
    expect(createSupplierSchema.safeParse({ categoryId: "cat_1", name: "Acme", capacityRating: "huge" }).success).toBe(false);
  });
});

describe("venue library template contract", () => {

  it("accepts a venue as its Pascal scene, with the venue rules", () => {
    expect(createTemplateSchema.safeParse({ name: "Hall", venueRules: "No confetti", pax: 100, scene }).success).toBe(true);
  });

  it("requires a scene and refuses the legacy canvas objects", () => {
    expect(createTemplateSchema.safeParse({ name: "Hall", pax: 100 }).success).toBe(false);
    expect(createTemplateSchema.safeParse({ name: "Hall", pax: 100, objects: [], scene: { format: "pascal-v2" } }).success).toBe(false);
  });
});

describe("risk likelihood and impact contract", () => {
  it("maps every rating pair to a severity on the 1-2 low, 3-4 medium, 6 high, 9 critical scale", () => {
    const ratings = ["low", "medium", "high"] as const;
    const grid = ratings.map((likelihood) => ratings.map((impact) => riskSeverityFromRatings(likelihood, impact)));
    expect(grid).toEqual([
      ["low", "low", "medium"],
      ["low", "medium", "high"],
      ["medium", "high", "critical"],
    ]);
  });

  it("accepts ratings without a severity and rejects unknown ratings", () => {
    const base = { phase: "closure", title: "Generator failure" };
    expect(createComplianceRiskSchema.safeParse({ ...base, likelihood: "high", impact: "low" }).success).toBe(true);
    expect(createComplianceRiskSchema.parse(base).severity).toBeUndefined();
    expect(createComplianceRiskSchema.safeParse({ ...base, likelihood: "certain" }).success).toBe(false);
  });
});

describe("coordinator role contracts", () => {
  it("treats a withdrawal from 48 hours before the Manila event day until it ends as an emergency", () => {
    // 18 Jun begins at 17 Jun 16:00 UTC in Manila, so the window is 15 Jun 16:00 UTC to 18 Jun 16:00 UTC.
    const eventDate = "2026-06-18";
    const at = (withdrawnAt: string, status = "cancelled") => isEmergencyCoordinatorWithdrawal({ status, withdrawnAt, eventDate });
    expect(at("2026-06-15T16:00:00.000Z")).toBe(true);
    expect(at("2026-06-17T20:00:00.000Z")).toBe(true);
    expect(at("2026-06-18T09:00:00.000Z")).toBe(true);
    expect(at("2026-06-18T15:59:59.000Z")).toBe(true);
    expect(at("2026-06-15T15:59:59.000Z")).toBe(false);
    expect(at("2026-06-18T16:00:00.000Z")).toBe(false);
    expect(at("2026-06-19T00:00:00.000Z")).toBe(false);
    expect(at("2026-06-17T20:00:00.000Z", "replaced")).toBe(false);
    expect(isEmergencyCoordinatorWithdrawal({ status: "cancelled", withdrawnAt: null, eventDate })).toBe(false);
    expect(isEmergencyCoordinatorWithdrawal({ status: "cancelled", withdrawnAt: "2026-06-17T00:00:00.000Z", eventDate: null })).toBe(false);
  });

  it("accepts the seven canonical roles and rejects new role values outside the catalog", () => {
    expect(COORDINATOR_ROLES).toEqual([
      "General Coordinator",
      "Event Day System Operator",
      "Registration Staff",
      "Floor Director",
      "Stage Director",
      "Ingress and Egress Assistant",
      "Usher",
    ]);
    for (const role of COORDINATOR_ROLES) expect(coordinatorRoleSchema.safeParse(role).success).toBe(true);
    expect(canonicalCoordinatorRole(" floor   director ")).toBe("Floor Director");
    expect(canonicalCoordinatorRole("Volunteer Lead")).toBeUndefined();
    expect(coordinatorRoleLabel("Event Day System Operator")).toBe("Onsite System Operator");
    expect(coordinatorRoleLabel(" event day  system operator")).toBe("Onsite System Operator");
    expect(coordinatorRoleLabel("Floor Director")).toBe("Floor Director");
    expect(coordinatorRoleLabel("Volunteer Lead")).toBe("Volunteer Lead");
    expect(coordinatorRoleSchema.safeParse("Operations Hero").success).toBe(false);
    expect(createCoordinatorAssignmentSchema.safeParse({ coordinatorId: "coord_1", role: "Operations Hero" }).success).toBe(false);
    expect(createCoordinatorCoverageRequirementSchema.safeParse({ role: "Operations Hero", required: 1 }).success).toBe(false);
    expect(createCoordinatorCoverageRequirementSchema.safeParse({ role: "Floor Director", mapFromRole: "Volunteer Lead", required: 1 }).success).toBe(true);
    expect(createCoordinatorCoverageRequirementSchema.safeParse({ role: "Floor Director", mapFromRole: "Usher", required: 1 }).success).toBe(false);
    expect(replaceCoordinatorAssignmentSchema.safeParse({ replacementCoordinatorId: "coord_2", replacementRole: "Operations Hero", reason: "Changed assignment" }).success).toBe(false);
  });

  it("validates coordinator role writes while preserving flexible issue routing labels", () => {
    expect(createEventDayTaskSchema.safeParse({ title: "Check in", assignedRole: "Operations Hero" }).success).toBe(false);
    expect(createEventTaskReassignmentSchema.safeParse({ toOwnerRole: "Operations Hero", reason: "Coverage change" }).success).toBe(false);
    expect(escalateEventDayTaskSchema.safeParse({ notes: "Need backup", ownerRole: "Operations Hero" }).success).toBe(false);
    expect(createUrgentIssueSchema.safeParse({ title: "Queue delay", ownerRole: "Finance" }).success).toBe(true);
    expect(updateUrgentIssueSchema.safeParse({ ownerRole: "Finance" }).success).toBe(true);
    expect(escalateLiveOpsRecordSchema.safeParse({ ownerRole: "Finance" }).success).toBe(true);
    expect(createEventScheduleSegmentSchema.safeParse({
      title: "Doors open",
      plannedStartAt: "2026-10-02T08:00:00.000Z",
      plannedEndAt: "2026-10-02T09:00:00.000Z",
      ownerRole: "Operations Hero",
    }).success).toBe(false);
    expect(createEventHandoffSchema.safeParse({
      dayId: "day_1",
      role: "Operations Hero",
      fromAssignmentId: "asg_1",
      toAssignmentId: "asg_2",
    }).success).toBe(false);
    expect(createEventHandoffSchema.safeParse({
      dayId: "day_1",
      role: "Floor Director",
      fromAssignmentId: "asg_1",
      toAssignmentId: "asg_1",
    }).success).toBe(false);
  });

  it("requires useful content in an end-of-day report", () => {
    expect(createEventEodReportSchema.safeParse({ dayId: "day_1" }).success).toBe(false);
    expect(createEventEodReportSchema.safeParse({ dayId: "day_1", progress: ["Doors opened"] }).success).toBe(true);
    expect(createEventEodReportSchema.safeParse({ dayId: "day_1", issues: ["Queue delay"] }).success).toBe(true);
    expect(createEventEodReportSchema.safeParse({ dayId: "day_1", risksForTomorrow: ["Confirm power"] }).success).toBe(true);
  });

  it("parses optional single and repeated skills in suggestion query parameters", () => {
    expect(coordinatorSuggestionsQuerySchema.parse({ role: "Usher" })).toEqual({ role: "Usher", skills: [] });
    expect(coordinatorSuggestionsQuerySchema.parse({ role: "Usher", skills: "registration" })).toEqual({ role: "Usher", skills: ["registration"] });
    expect(coordinatorSuggestionsQuerySchema.parse({ role: "Usher", skills: ["registration", "first aid"] })).toEqual({ role: "Usher", skills: ["registration", "first aid"] });
    expect(coordinatorSuggestionsQuerySchema.safeParse({ role: "Usher", skills: Array.from({ length: 21 }, () => "skill") }).success).toBe(false);
  });
});
describe("event-ops write schemas", () => {
  it("accepts a non-empty secondary Client account id and rejects blank or missing ids", () => {
    expect(grantSecondaryClientAccessSchema.safeParse({ userId: " client_123 " })).toEqual({
      success: true,
      data: { userId: "client_123" },
    });
    expect(grantSecondaryClientAccessSchema.safeParse({ userId: "   " }).success).toBe(false);
    expect(grantSecondaryClientAccessSchema.safeParse({}).success).toBe(false);
  });

  it("validates supplier creation fields used by the PMCM command adapter", () => {
    expect(createSupplierSchema.safeParse({ categoryId: "cat_1", name: " " }).success).toBe(false);
    expect(
      createSupplierSchema.safeParse({
        categoryId: "cat_1",
        name: "Sound and Light Co.",
        email: "not-an-email",
      }).success,
    ).toBe(false);
    expect(
      createSupplierSchema.safeParse({
        categoryId: "cat_1",
        name: "Sound and Light Co.",
        email: "hello@sound.test",
      }).success,
    ).toBe(true);
  });

  it("accepts a valid inquiry payload", () => {
    const parsed = createPrismInquirySchema.parse({
      clientName: "Maria Santos",
      email: "maria@samplecorp.test",
      eventName: "Leadership Forum",
      eventDate: "2026-06-18",
      clientType: "Corporate",
      source: "P.R.I.S.M Website",
      message: "Need full planning support.",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
    });
    expect(parsed.email).toBe("maria@samplecorp.test");
    expect(parsed.eventDate).toBe("2026-06-18");
  });

  it("trims and accepts only the catalog client categories", () => {
    const base = {
      clientName: "Maria Santos",
      email: "maria@samplecorp.test",
      eventName: "Leadership Forum",
      eventDate: "2026-06-18",
      source: "P.R.I.S.M Website",
      message: "Need full planning support.",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
    } as const;
    expect(createPrismInquirySchema.parse({ ...base, clientType: " Individual " }).clientType).toBe("Individual");
    expect(createPrismInquirySchema.parse({ ...base, clientType: "Organization" }).clientType).toBe("Organization");
    for (const retired of ["Private", " Private ", "Non-profit", "School", "Other", "Private celebration", ""]) {
      expect(createPrismInquirySchema.safeParse({ ...base, clientType: retired }).success).toBe(false);
    }
  });

  it("rejects invalid inquiry email and date", () => {
    const result = createPrismInquirySchema.safeParse({
      clientName: "Maria",
      email: "not-an-email",
      eventName: "Forum",
      eventDate: "not-a-date",
      clientType: "Corporate",
      message: "Hello",
    });
    expect(result.success).toBe(false);
  });

  it("accepts the selected named and anonymous public check-in shapes", () => {
    expect(createGuestCheckInSchema.parse({
      checkInMode: "name_search",
      guestName: "  Ana Reyes  ",
      idempotencyKey: "00000000-0000-4000-8000-000000000001",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      marketingConsentAccepted: false,
    })).toEqual({
      checkInMode: "name_search",
      guestName: "Ana Reyes",
      idempotencyKey: "00000000-0000-4000-8000-000000000001",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      marketingConsentAccepted: false,
    });
    expect(createGuestCheckInSchema.parse({
      checkInMode: "headcount",
      idempotencyKey: "00000000-0000-4000-8000-000000000002",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
    })).toEqual({
      checkInMode: "headcount",
      idempotencyKey: "00000000-0000-4000-8000-000000000002",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
    });
  });

  it.each([
    ["blank name", { checkInMode: "name_search", guestName: "   ", idempotencyKey: "00000000-0000-4000-8000-000000000003", privacyConsentAccepted: true }],
    ["headcount with a name", { checkInMode: "headcount", guestName: "Ana Reyes", idempotencyKey: "00000000-0000-4000-8000-000000000004", privacyConsentAccepted: true }],
    ["unsupported mode", { checkInMode: "walk_in", guestName: "Ana Reyes", idempotencyKey: "00000000-0000-4000-8000-000000000005", privacyConsentAccepted: true }],
  ])("rejects malformed public check-in shape: %s", (_label, input) => {
    expect(createGuestCheckInSchema.safeParse(input).success).toBe(false);
  });

  it.each([
    ["roster entry id", { rosterEntryId: "roster_1" }],
    ["walk-in state", { walkIn: true }],
    ["verification state", { verificationStatus: "verified" }],
    ["attendance state", { status: "checked_in" }],
  ])("rejects client-owned check-in state: %s", (_label, serverState) => {
    expect(createGuestCheckInSchema.safeParse({
      checkInMode: "name_search",
      guestName: "Ana Reyes",
      idempotencyKey: "00000000-0000-4000-8000-000000000006",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      ...serverState,
    }).success).toBe(false);
    expect(createGuestCheckInSchema.safeParse({
      checkInMode: "headcount",
      idempotencyKey: "00000000-0000-4000-8000-000000000007",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      ...serverState,
    }).success).toBe(false);
  });

  it("requires a UUID request key for public check-in retries", () => {
    expect(createGuestCheckInSchema.safeParse({
      checkInMode: "headcount",
      idempotencyKey: "not-a-uuid",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
    }).success).toBe(false);
  });

  it("accepts only a generic public check-in receipt", () => {
    expect(guestCheckInReceiptSchema.parse({ accepted: true })).toEqual({ accepted: true });
    for (const privateField of [
      "guestName",
      "rosterEntryId",
      "status",
      "verificationStatus",
      "checkInMode",
    ]) {
      expect(guestCheckInReceiptSchema.safeParse({
        accepted: true,
        [privateField]: "private",
      }).success).toBe(false);
    }
  });

  it("imports each roster row's RSVP and dietary needs, and names the row of an unknown RSVP", () => {
    const rows = [
      { sourceKey: "a", guestName: "Ana Reyes", rsvp: "confirmed", dietary: " Vegetarian " },
      { sourceKey: "b", guestName: "Ben Cruz", rsvp: "maybe" },
    ];
    expect(importGuestRosterSchema.parse({ source: "csv", rows: [rows[0]] }).rows[0]).toMatchObject({ rsvp: "confirmed", dietary: "Vegetarian" });
    const result = importGuestRosterSchema.safeParse({ source: "csv", rows });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["rows", 1, "rsvp"]);
  });

  it("accepts the review queue flag only as a boolean", () => {
    expect(guestRosterSearchSchema.parse({ reviewQueue: true })).toEqual({ reviewQueue: true });
    expect(guestRosterSearchSchema.safeParse({ reviewQueue: "true" }).success).toBe(false);
  });

  it("accepts only the supported guest privacy classifications", () => {
    for (const classification of ["private", "public", "unclassified"]) {
      expect(guestPrivacyClassificationSchema.parse(classification)).toBe(classification);
      expect(updateGuestPrivacyClassificationSchema.parse({ classification })).toEqual({ classification });
    }
    expect(guestPrivacyClassificationSchema.safeParse("internal").success).toBe(false);
    expect(updateGuestPrivacyClassificationSchema.safeParse({ classification: "internal" }).success).toBe(false);
    expect(updateGuestPrivacyClassificationSchema.safeParse({ classification: "private", eventId: "evt_1" }).success).toBe(false);
  });

  it("validates guest feedback rating bounds", () => {
    expect(
      createGuestFeedbackSchema.safeParse({
        guestName: "Alex",
        rating: 6,
      }).success,
    ).toBe(false);
    expect(
      createGuestFeedbackSchema.safeParse({
        guestName: "Alex",
        rating: 5,
        privacyConsentAccepted: true,
        privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      }).success,
    ).toBe(true);
    expect(
      createGuestFeedbackSchema.safeParse({ guestName: "Alex", rating: 5 }).success,
    ).toBe(false);
    expect(
      createGuestFeedbackSchema.safeParse({
        guestName: "Alex",
        rating: 5,
        privacyConsentAccepted: false,
      }).success,
    ).toBe(false);
  });

  it("requires a guest name and explicit privacy consent for coordinator walk-ins", () => {
    expect(coordinatorWalkInCheckInSchema.parse({ guestName: "  Alex Santos  ", privacyConsentAccepted: true })).toEqual({
      guestName: "Alex Santos",
      privacyConsentAccepted: true,
    });
    expect(coordinatorWalkInCheckInSchema.safeParse({ guestName: "Alex Santos", privacyConsentAccepted: false }).success).toBe(false);
    expect(coordinatorWalkInCheckInSchema.safeParse({ guestName: "  ", privacyConsentAccepted: true }).success).toBe(false);
  });

  it("requires explicit consent for account approval requests", () => {
    expect(requestApprovalSchema.safeParse({ email: "ana@example.test" }).success).toBe(false);
    expect(requestApprovalSchema.safeParse({ email: "ana@example.test", privacyConsentAccepted: false }).success).toBe(false);
    expect(requestApprovalSchema.safeParse({ email: "ana@example.test", privacyConsentAccepted: true }).success).toBe(false);
    expect(requestApprovalSchema.safeParse({ email: "ana@example.test", privacyConsentAccepted: true, privacyNoticeVersion: "" }).success).toBe(false);
    expect(requestApprovalSchema.safeParse({ email: "ana@example.test", privacyConsentAccepted: true, privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION }).success).toBe(true);
    expect(requestApprovalSchema.safeParse({ email: "ana@example.test", privacyConsentAccepted: true, privacyNoticeVersion: "2026-05-01" }).success).toBe(false);
  });

  it("accepts an acknowledgement of the current privacy notice only", () => {
    expect(acknowledgePrivacyNoticeSchema.safeParse({ version: PRISM_PRIVACY_NOTICE_VERSION }).success).toBe(true);
    expect(acknowledgePrivacyNoticeSchema.safeParse({ version: "2026-05-01" }).success).toBe(false);
    expect(acknowledgePrivacyNoticeSchema.safeParse({}).success).toBe(false);
  });

  it("caps inbox paging at one hundred pages and rejects invalid offsets", () => {
    expect(pmcmCommandInboxQuerySchema.parse({ page: "2" })).toEqual({ page: 2 });
    expect(pmcmCommandInboxQuerySchema.parse({})).toEqual({ page: 0 });
    expect(pmcmCommandInboxQuerySchema.safeParse({ page: "-1" }).success).toBe(false);
    expect(pmcmCommandInboxQuerySchema.safeParse({ page: "100" }).success).toBe(true);
    expect(pmcmCommandInboxQuerySchema.safeParse({ page: "101" }).success).toBe(false);
  });

  it("defaults decision log paging, accepts only known kinds, and bounds page size", () => {
    expect(decisionLogQuerySchema.parse({})).toEqual({ page: 0, pageSize: 25 });
    expect(decisionLogQuerySchema.parse({ kind: "archive_override", page: "1", pageSize: "10" })).toEqual({ kind: "archive_override", page: 1, pageSize: 10 });
    for (const invalid of [{ kind: "audit" }, { page: "-1" }, { page: "101" }, { pageSize: "0" }, { pageSize: "101" }]) {
      expect(decisionLogQuerySchema.safeParse(invalid).success).toBe(false);
    }
  });

  it("requires reasons for negative moderation and at least one consent withdrawal", () => {
    expect(moderateGuestFeedbackSchema.safeParse({ action: "approve" }).success).toBe(true);
    expect(moderateGuestFeedbackSchema.safeParse({ action: "reject" }).success).toBe(false);
    expect(moderateGuestFeedbackSchema.safeParse({ action: "hide", reason: "Contains private details" }).success).toBe(true);
    expect(withdrawGuestFeedbackConsentSchema.safeParse({}).success).toBe(false);
    expect(withdrawGuestFeedbackConsentSchema.safeParse({ withdrawMarketingConsent: true }).success).toBe(true);
  });

  it("validates supplier event-day status enum", () => {
    expect(updateSupplierEventStatusSchema.safeParse({ status: "arrived" }).success).toBe(true);
    expect(updateSupplierEventStatusSchema.safeParse({ status: "maybe" }).success).toBe(false);
  });

  it("validates PMCM supplier review ratings, notes, and dimensions", () => {
    const parsed = createSupplierReviewSchema.parse({
      eventId: "evt_close_1",
      rating: 5,
      notes: "Delivered on time and handled the stage reset well.",
      reviewedBy: "Maxine",
      dimensionRatings: [{ dimensionId: "dim_reliability", rating: 5 }],
      idempotencyKey: "review-draft-1",
    });

    expect(parsed.eventId).toBe("evt_close_1");
    expect(parsed).not.toHaveProperty("reviewedBy");
    expect(parsed.dimensionRatings?.[0].rating).toBe(5);
    expect(createSupplierReviewSchema.safeParse({ rating: 0, notes: "Too low" }).success).toBe(false);
    expect(createSupplierReviewSchema.safeParse({ rating: 6, notes: "Too high" }).success).toBe(false);
    expect(createSupplierReviewSchema.safeParse({ rating: 5, notes: "" }).success).toBe(false);
    expect(
      createSupplierReviewSchema.safeParse({
        rating: 5,
        notes: "Good",
        dimensionRatings: [{ dimensionId: "dim_reliability", rating: 6 }],
      }).success,
    ).toBe(false);
  });

  it("validates supplier quote amount", () => {
    expect(submitSupplierQuoteSchema.safeParse({ amount: 12000 }).success).toBe(true);
    expect(submitSupplierQuoteSchema.safeParse({ amount: -1 }).success).toBe(false);
  });

  it("requires document ownership, target, verified actor, and replay metadata on registration", () => {
    const input = {
      eventId: "evt_1",
      documentKind: "supplier_contract",
      logicalTarget: { kind: "supplier_quote_request", id: "qr_1" },
      fileName: "contract.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2048,
      status: "submitted",
      verifiedActor: {
        actorId: "supplier_1",
        actorRole: "supplier",
        actorEmail: "supplier@example.test",
        actorName: "Supplier",
        supplierId: "sup_1",
        expiresAt: "2026-10-04T12:00:00.000Z",
      },
      idempotencyKey: "contract-submit-1",
    };
    expect(registerLifecycleDocumentSchema.safeParse(input).success).toBe(true);
    expect(registerLifecycleDocumentSchema.safeParse({
      ...input,
      logicalTarget: { kind: "billing_statement", id: "bill_1" },
    }).success).toBe(false);
  });

  it("requires an event and reason for supplier reliability and promotion actions", () => {
    expect(createSupplierReliabilityNoteSchema.safeParse({ eventId: "evt_1", note: "On time" }).success).toBe(true);
    expect(createSupplierReliabilityNoteSchema.safeParse({ eventId: "", note: "On time" }).success).toBe(false);
    expect(promoteSupplierSchema.safeParse({ eventId: "evt_1", tier: "tier_1", reason: "Completed assessment" }).success).toBe(true);
    expect(promoteSupplierSchema.safeParse({ eventId: "evt_1", tier: "pending_first_event", reason: "Promote" }).success).toBe(false);
  });

  it("validates inquiry status transitions", () => {
    expect(updateInquiryStatusSchema.safeParse({ status: "accepted" }).success).toBe(true);
    expect(updateInquiryStatusSchema.safeParse({ status: "nope" }).success).toBe(false);
  });

  it("accepts a decline with or without a listed reason and rejects an unlisted one", () => {
    expect(updateInquiryStatusSchema.safeParse({ status: "declined" }).success).toBe(true);
    expect(updateInquiryStatusSchema.safeParse({ status: "declined", declineReason: "Budget Too Low" }).success).toBe(true);
    expect(updateInquiryStatusSchema.safeParse({ status: "declined", declineReason: "Bored" }).success).toBe(false);
  });

  it("keeps PMCM triage and organization fields out of the public inquiry contract", () => {
    const parsed = createPrismInquirySchema.parse({
      clientName: "Maria Santos",
      email: "maria@samplecorp.test",
      eventName: "Leadership Forum",
      eventDate: "2026-06-18",
      clientType: "Corporate",
      source: "P.R.I.S.M Website",
      message: "Need full planning support.",
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      organizationKey: "spoofed",
      mergedIntoInquiryId: "inq_primary",
      duplicateOfInquiryId: "inq_other",
      loggedByRole: "pmcm-admin",
      loggedByName: "Spoofed Admin",
      highFit: true,
    });
    expect(parsed).not.toHaveProperty("organizationKey");
    expect(parsed).not.toHaveProperty("mergedIntoInquiryId");
    expect(parsed).not.toHaveProperty("duplicateOfInquiryId");
    expect(parsed).not.toHaveProperty("loggedByRole");
    expect(parsed).not.toHaveProperty("highFit");
  });

  it("requires a source inquiry and a reason for PMCM organization merges", () => {
    expect(mergeInquirySchema.safeParse({ sourceInquiryId: "inq_dup", reason: "Same company" }).success).toBe(true);
    expect(mergeInquirySchema.safeParse({ sourceInquiryId: "", reason: "Same company" }).success).toBe(false);
    expect(mergeInquirySchema.safeParse({ sourceInquiryId: "inq_dup", reason: "   " }).success).toBe(false);
    expect(mergeInquirySchema.safeParse({ reason: "Same company" }).success).toBe(false);
  });

  it("requires a revision note only when the client requests a proposal change", () => {
    expect(reviewEventProposalSchema.safeParse({ action: "approve" }).success).toBe(true);
    expect(reviewEventProposalSchema.safeParse({ action: "request_revision" }).success).toBe(false);
    expect(
      reviewEventProposalSchema.safeParse({
        action: "request_revision",
        revisionNote: "Please reduce the AV package.",
      }).success,
    ).toBe(true);
  });

  it("validates archive search month as YYYY-MM", () => {
    expect(archiveSearchFiltersSchema.safeParse({ venue: "Shangri-La", month: "2026-06" }).success).toBe(true);
    expect(archiveSearchFiltersSchema.safeParse({ month: "June" }).success).toBe(false);
  });

  it("requires a decline reason for supplier application review", () => {
    expect(
      reviewSupplierApplicationSchema.safeParse({ action: "request_proposal" }).success,
    ).toBe(true);
    expect(reviewSupplierApplicationSchema.safeParse({ action: "decline" }).success).toBe(false);
    expect(
      reviewSupplierApplicationSchema.safeParse({
        action: "decline",
        declineReason: "Outside current roster",
      }).success,
    ).toBe(true);
  });

  it("validates registration platform writes", () => {
    expect(
      createRegistrationPlatformSchema.safeParse({
        platformType: "xperto",
        expectedPaxMin: 200,
        expectedPaxMax: 250,
      }).success,
    ).toBe(true);
    expect(createRegistrationPlatformSchema.safeParse({ platformType: "ticketmaster" }).success).toBe(false);
    expect(updateRegistrationPlatformSchema.safeParse({ status: "live" }).success).toBe(true);
    expect(updateRegistrationPlatformSchema.safeParse({ status: "done" }).success).toBe(false);
    expect(
      importHeadcountSchema.safeParse({ headcountSource: "XPERTO", importedHeadcount: 180 }).success,
    ).toBe(true);
    expect(
      importHeadcountSchema.safeParse({ headcountSource: "XPERTO", importedHeadcount: -1 }).success,
    ).toBe(false);
  });

  it("validates supplier application input", () => {
    expect(
      createSupplierApplicationSchema.safeParse({
        companyName: "Northstar Events",
        contactName: "Ava Cruz",
        email: "ava@northstar.test",
        privacyConsentAccepted: true,
        privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      }).success,
    ).toBe(true);
    expect(
      createSupplierApplicationSchema.safeParse({
        companyName: "Northstar Events",
        contactName: "Ava Cruz",
        email: "not-an-email",
      }).success,
    ).toBe(false);
  });

  it("drops a self-declared BNI flag from a supplier application; PMCM sets it in the directory (UAT 8.2)", () => {
    const parsed = createSupplierApplicationSchema.parse({
      companyName: "Northstar Events",
      contactName: "Ava Cruz",
      email: "ava@northstar.test",
      bniMember: true,
      privacyConsentAccepted: true,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
    });
    expect(parsed).not.toHaveProperty("bniMember");
  });

  it("accepts affected area without accepting a caller-supplied reporter", () => {
    const parsed = createUrgentIssueSchema.parse({
      title: "Power outage",
      severity: "critical",
      affectedArea: "North Wing",
      openedBy: "Spoofed Administrator",
    });

    expect(parsed.affectedArea).toBe("North Wing");
    expect(parsed).not.toHaveProperty("openedBy");
  });

  it("covers the remaining live-ops write contracts", () => {
    const attendance = updateCoordinatorAttendanceSchema.parse({ status: "present", markedBy: "Spoofed Operator" });
    expect(attendance).not.toHaveProperty("markedBy");
    expect(updateUrgentIssueSchema.safeParse({ affectedArea: "North Wing" }).success).toBe(true);
    expect(escalateLiveOpsRecordSchema.safeParse({ notes: "Need backup" }).success).toBe(true);
    expect(
      replaceCoordinatorAssignmentSchema.safeParse({
        replacementCoordinatorId: "coord_backup",
        role: "Usher",
        reason: "Sick leave",
      }).success,
    ).toBe(true);
    const verification = verifySupplierStatusSchema.parse({ verificationStatus: "verified", verifiedBy: "Spoofed Operator" });
    expect(verification).not.toHaveProperty("verifiedBy");
    expect(verifySupplierStatusSchema.safeParse({ verificationStatus: "self_reported" }).success).toBe(false);
  });

  it("parseContract throws PrismContractError with issues", () => {
    expect(() =>
      parseContract(createPrismInquirySchema, { clientName: "" }, "Create inquiry"),
    ).toThrow(PrismContractError);
  });

  it("keeps floorplan writes on shared Zod contracts", () => {
    expect(
      createFloorPlanDraftSchema.safeParse({
        name: "Official layout",
        sourceType: "blank",
        width: 1200,
        height: 800,
      }).success,
    ).toBe(true);
    expect(
      createFloorPlanPreferenceSchema.safeParse({
        name: "Client preference",
        seatingStyle: "banquet",
        stagePreference: "front",
        flowNotes: "Keep a wide aisle",
        guestCount: 120,
        constraints: ["Accessible entrance"],
        scene,
      }).success,
    ).toBe(true);
    expect(
      createFloorPlanPreferenceSchema.safeParse({
        name: "Client preference",
        seatingStyle: "banquet",
        stagePreference: "front",
        flowNotes: "Keep a wide aisle",
        guestCount: 0,
        constraints: [],
      }).success,
    ).toBe(false);
  });

  it("validates the client briefing write contract", () => {
    expect(
      submitBriefingSchema.safeParse({
        venue: "BGC Convention Hall",
        guestCount: 250,
        budgetRange: "500000-750000",
        serviceRequirements: ["registration", "stage"],
        notes: "Executive audience",
      }).success,
    ).toBe(true);
    expect(
      submitBriefingSchema.safeParse({
        venue: "",
        guestCount: 0,
        budgetRange: "",
        serviceRequirements: ["registration"],
        notes: "",
      }).success,
    ).toBe(false);
  });

  it("keeps conforme uploads on the shared file contract", () => {
    expect(uploadConformeSchema.safeParse({ fileName: "signed-conforme.pdf" }).success).toBe(true);
    expect(uploadConformeSchema.safeParse({ fileName: "malware.exe" }).success).toBe(false);
  });

  it("validates staffing availability, coverage, and acknowledgement writes", () => {
    expect(createCoordinatorAssignmentSchema.safeParse({ coordinatorId: "coord_1", role: "Floor Director" }).success).toBe(true);
    expect(createCoordinatorAssignmentSchema.safeParse({ role: "Floor Director" }).success).toBe(false);
    expect(coordinatorAssignmentAcknowledgementSchema.safeParse({ decision: "acknowledged" }).success).toBe(true);
    expect(coordinatorAssignmentAcknowledgementSchema.safeParse({ decision: "declined" }).success).toBe(false);
    expect(withdrawCoordinatorAssignmentSchema.safeParse({ reason: "No longer available" }).success).toBe(true);
    expect(withdrawCoordinatorAssignmentSchema.safeParse({ reason: " " }).success).toBe(false);
    expect(createCoordinatorAvailabilitySchema.safeParse({
      startsAt: "2026-06-18T00:00:00.000Z",
      endsAt: "2026-06-19T00:00:00.000Z",
      kind: "blocked",
    }).success).toBe(true);
    expect(createCoordinatorAvailabilitySchema.safeParse({
      startsAt: "2026-06-19T00:00:00.000Z",
      endsAt: "2026-06-18T00:00:00.000Z",
    }).success).toBe(false);
    expect(createCoordinatorCoverageRequirementSchema.safeParse({ role: "Floor Director", required: 2 }).success).toBe(true);
    expect(createCoordinatorCoverageRequirementSchema.safeParse({ role: "Floor Director", required: -1 }).success).toBe(false);
  });

  it("acceptsOptionalTrimmedClientOcularVisitNote", () => {
    expect(submitClientOcularVisitSchema.parse({ clientNote: "  Please coordinate with security.  " })).toEqual({
      clientNote: "Please coordinate with security.",
    });
    expect(submitClientOcularVisitSchema.parse({})).toEqual({});
  });

  it("requiresOffsetDatetimeForOcularVisitSchedule", () => {
    expect(scheduleOcularVisitSchema.safeParse({ scheduledAt: "2026-10-14T09:00:00+08:00" }).success).toBe(true);
    expect(scheduleOcularVisitSchema.safeParse({ scheduledAt: "2026-10-14T09:00:00" }).success).toBe(false);
  });

  it("keeps an optional trimmed PMCM note on an ocular visit schedule", () => {
    expect(scheduleOcularVisitSchema.parse({ scheduledAt: "2026-10-14T09:00:00+08:00", note: "  Gate 2 access  " }))
      .toEqual({ scheduledAt: "2026-10-14T09:00:00+08:00", note: "Gate 2 access" });
    expect(scheduleOcularVisitSchema.parse({ scheduledAt: "2026-10-14T09:00:00+08:00" })).toEqual({ scheduledAt: "2026-10-14T09:00:00+08:00" });
  });

  it("rejectsBlankOcularVisitWaiverReason", () => {
    expect(waiveOcularVisitSchema.safeParse({ reason: "  " }).success).toBe(false);
    expect(waiveOcularVisitSchema.parse({ reason: "  Venue access is unavailable.  " })).toEqual({
      reason: "Venue access is unavailable.",
    });
  });
});

describe("file requirement contracts", () => {
  const base = { key: "venue_permit", label: "Venue permit", ownerRole: "client", visibleToRoles: ["pmcm-admin", "client"] };

  it("requires a reason for rejecting a supplier submission and rejects duplicate targets", () => {
    expect(reviewRequirementFileSchema.safeParse({ documentId: "doc_1", decision: "reject", reason: "  " }).success).toBe(false);
    expect(reviewRequirementFileSchema.parse({ documentId: "doc_1", decision: "reject", reason: " Expired " }).reason).toBe("Expired");
    expect(updateFileRequirementSchema.safeParse({ targetSupplierIds: ["supplier_a", "supplier_a"] }).success).toBe(false);
  });

  it("defaults custom requirements to required and custom source, and accepts an offset due date", () => {
    expect(createFileRequirementSchema.parse({ ...base, dueAt: "2026-10-25T23:59:59+08:00" })).toMatchObject({
      required: true,
      sourceWorkflow: "custom",
      dueAt: "2026-10-25T23:59:59+08:00",
    });
  });

  it.each([
    ["visibility without PMCM", { ...base, visibleToRoles: ["client"] }],
    ["an owner who cannot see the item", { ...base, ownerRole: "supplier" }],
    ["a guest role", { ...base, visibleToRoles: ["pmcm-admin", "guest"] }],
    ["a key with spaces", { ...base, key: "Venue permit" }],
    ["a date-only due date", { ...base, dueAt: "2026-10-25" }],
    ["an unknown field", { ...base, storageUrl: "https://example.test" }],
  ])("rejects %s", (_label, input) => {
    expect(createFileRequirementSchema.safeParse(input).success).toBe(false);
  });

  it("requires at least one changed field on update and allows clearing the due date", () => {
    expect(updateFileRequirementSchema.safeParse({ expectedRevision: 2 }).success).toBe(false);
    expect(updateFileRequirementSchema.parse({ dueAt: null, expectedRevision: 2 })).toEqual({ dueAt: null, expectedRevision: 2 });
  });

  it("lets PMCM log an inquiry on behalf with basic detail only, and flags it Pending Full Details until the rest is filled", () => {
    expect(logInquiryOnBehalfSchema.safeParse({ clientName: "Ada", email: "ada@acme.test", eventName: "Gala", eventDate: "2099-01-15" }).success).toBe(true);
    expect(logInquiryOnBehalfSchema.safeParse({ clientName: "", email: "ada@acme.test", eventName: "Gala", eventDate: "2099-01-15" }).success).toBe(false);

    const basic = { clientName: "Ada", email: "ada@acme.test", eventName: "Gala", eventDate: "2099-01-15", clientType: "", source: "", message: "" };
    expect(inquiryPendingFullDetails(basic)).toBe(true);
    expect(inquiryPendingFullDetails({ ...basic, clientType: "Corporate", source: "BNI Referral", message: "Need a venue" })).toBe(false);
    expect(inquiryPendingFullDetails({ ...basic, clientType: "Corporate", source: "BNI Referral", message: "   " })).toBe(true);
  });
});

describe("guest pass code typed at the desk", () => {
  it("reads a code typed as the pass shows it, in groups of four, as the bare token", () => {
    // A synthetic 32-character pass code in the token alphabet; real codes are random.
    const passCode = "pass-code_".repeat(3) + "AB";
    const shown = passCode.match(/.{1,4}/g)!.join(" ");
    expect(guestQrPassToken(shown)).toBe(passCode);
    expect(guestQrCheckInSchema.parse({ token: shown })).toEqual({ token: passCode });
    expect(guestQrPassToken(`prism-pass:${passCode}`)).toBe(passCode);
    expect(guestQrCheckInSchema.safeParse({ token: "too short" }).success).toBe(false);
  });
});

describe("updateInquiryStatusSchema decline reason (UAT 3.7)", () => {
  it("needs PMCM's words when the reason is Other, and stores them with it", async () => {
    const { updateInquiryStatusSchema, storedInquiryDeclineReason } = await import("./index.js");
    expect(updateInquiryStatusSchema.safeParse({ status: "declined", declineReason: "Other" }).success).toBe(false);
    expect(updateInquiryStatusSchema.safeParse({ status: "declined", declineReason: "Other", declineReasonDetail: "  " }).success).toBe(false);
    const parsed = updateInquiryStatusSchema.parse({ status: "declined", declineReason: "Other", declineReasonDetail: " Venue is outside Metro Manila " });
    expect(storedInquiryDeclineReason(parsed)).toBe("Other: Venue is outside Metro Manila");
    expect(storedInquiryDeclineReason({ declineReason: "Budget Too Low", declineReasonDetail: "ignored" })).toBe("Budget Too Low");
    expect(storedInquiryDeclineReason({})).toBeNull();
  });
});
