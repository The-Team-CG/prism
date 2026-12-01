import type { PrismAccountInvitationOutcome, PrismProjectLike, PrismUserRole } from "./core.js";
import type { PrismLifecycleStage } from "../lifecycle.js";
import type { FloorplanSceneDocument } from "../schemas/floorplan-scene.js";

/** A client portal invitation re-sent for an inquiry, with the inquiry as it now stands. */
export interface PrismPortalInvitationResend {
  outcome: PrismAccountInvitationOutcome;
  inquiry: PrismInquiry;
}

export interface PrismInquiryMergeRecord {
  id: string;
  primaryInquiryId: string;
  mergedInquiryId: string;
  mergedInquiryName: string;
  matchBasis: "organization" | "email";
  reason: string;
  actorName: string;
  actorRole: string;
  createdAt: string;
}

export interface PrismInquiry {
  id: string;
  clientName: string;
  companyName: string;
  email: string;
  eventName: string;
  eventType: string;
  eventDate: string;
  clientType: string;
  source: "Facebook" | "Website" | "BNI" | "Walk-In" | "Log on Behalf" | string;
  channel?: string | null;
  normalizedEmail?: string;
  referralDetails?: string;
  loggedByRole?: string | null;
  loggedByName?: string | null;
  duplicateOfInquiryId?: string | null;
  previousDeclinedInquiryId?: string | null;
  previousDeclineReason?: string | null;
  duplicate?: boolean;
  previouslyDeclined?: boolean;
  organizationKey?: string | null;
  mergedIntoInquiryId?: string | null;
  mergeHistory?: PrismInquiryMergeRecord[];
  parallelInquiryIds?: string[];
  highFit?: boolean;
  message: string;
  /** Derived for inquiries logged on behalf of a client; PMCM-only, never on public receipts. */
  pendingFullDetails?: boolean;
  seatingArrangement?: string | null;
  stagePosition?: string | null;
  setupNotes?: string | null;
  status: string;
  declineReason?: string | null;
  acceptedAt?: string | null;
  pendingAt?: string | null;
  declinedAt?: string | null;
  conformeSentAt?: string | null;
  conformeSignedAt?: string | null;
  portalActivatedAt?: string | null;
  followUpIntervalDays?: number;
  lastConformeReminderAt?: string | null;
  reminderDueAt?: string | null;
  reminderDue?: boolean;
  portalInvitationStatus?: "not_sent" | "sent" | "opened" | "expired" | string;
  portalInvitationSentAt?: string | null;
  portalInvitationOpenedAt?: string | null;
  portalInvitationExpiresAt?: string | null;
  /** FR-50: on the public receipt only. The submitter's edit link token and when the edit window closes. */
  editToken?: string;
  editableUntil?: string;
  /** FR-02: "standard" or "bidding". */
  intakePath?: "standard" | "bidding";
  bidStatus?: "preparing" | "submitted" | "won" | "lost" | null;
  bidDueAt?: string | null;
  createdAt: string;
}

export interface PrismFloorPlanPreference {
  seatingStyle: string;
  stagePreference: string;
  flowNotes: string;
  guestCount: number;
  constraints: string[];
  notes?: string;
}

export interface PrismFloorPlanActor {
  name: string;
  role: string;
}

export interface PrismFloorPlanCreator extends PrismFloorPlanActor {
  actorId: string;
}

export interface PrismFloorPlanSnapshot {
  id: string;
  name: string;
  venue: string;
  width: number;
  height: number;
  gridSize: number;
  pax: number;
  objects?: PrismProjectLike["objects"];
  guests?: PrismProjectLike["guests"];
  suppliers?: PrismProjectLike["suppliers"];
  seats?: unknown[];
  seatCategories?: unknown[];
  /** The Pascal scene; absent or null for a plan that has none yet. */
  scene?: FloorplanSceneDocument | null;
  sceneFormat?: string;
  updatedAt?: string;
}

export interface PrismFloorPlanDraft {
  id: string;
  eventId: string;
  floorPlanId: string;
  name: string;
  status:
    | "client_submitted"
    | "pmcm_draft"
    | "in_review"
    | "revision_requested"
    | "approved"
    | string;
  isActive: boolean;
  sourceType: "client_preference" | "blank" | "template" | string;
  createdByRole?: PrismUserRole | string;
  clientPreference?: PrismFloorPlanPreference;
  submittedSnapshot?: PrismFloorPlanSnapshot;
  approvedSnapshot?: PrismFloorPlanSnapshot;
  submittedAt?: string;
  reviewedAt?: string;
  approvedAt?: string;
  submittedSnapshotAt?: string;
  approvedSnapshotAt?: string;
  revisionComment?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrismFloorPlanSnapshotVersion {
  id: string;
  eventId: string;
  draftId: string;
  round: number;
  snapshotType: "submitted" | "approved";
  snapshot: PrismFloorPlanSnapshot;
  createdByRole: PrismUserRole | string;
  createdAt: string;
}

export interface PrismEvent {
  id: string;
  inquiryId: string;
  /** FR-24: modules PMCM switched off for this event. */
  disabledModules?: Array<"floorplans" | "games" | "venue_scouting" | "accreditation" | "logistics" | "client_owned_suppliers">;
  clientName: string;
  eventName: string;
  eventDate: string;
  /** The inquiry's event type ("Wedding", "Corporate Event"…); it picks the event's generated cover. */
  eventType?: string;
  /** A stored image PMCM chose as the event's cover; read it through the event's cover route. Null shows the generated cover. */
  coverObjectId?: string | null;
  venue?: string;
  walkInPolicy?: "closed" | "open" | "threshold";
  walkInThreshold?: number;
  actualEndedAt?: string | null;
  actualEndedBy?: string | null;
  status: string;
  clientPortalStatus: "locked" | "limited" | "unlocked";
  clientEventDayViewEnabled?: boolean;
  readiness: string;
  /** PMCM-set; only private events under 200 guests can use table assignment and the seating list. */
  privacy?: "private" | "public";
  archived: boolean;
  floorPlanStatus: string;
  floorPlanId?: string | null;
  guestAccessCode?: string;
  proposalClientStatus?: "pending" | "approved" | "revision_requested";
  proposalRevisionCount?: number;
  proposalReviewedAt?: string | null;
  proposalReviewedBy?: string | null;
  freezeStatus?: "open" | "frozen" | string;
  freezeAt?: string | null;
  freezeDeadlineAt?: string | null;
  freezeReason?: string;
  activeFloorPlanDraftId?: string;
  floorPlanDrafts?: PrismFloorPlanDraft[];
}

export interface PrismEventDecisionRescheduleConflict {
  assignmentId: string;
  coordinatorName: string;
  reason: "double_booking" | "unavailable";
  conflictEventId?: string;
  conflictEventName?: string;
}

export interface PrismEventDecisionAssignmentImpact {
  releasedAssignmentIds: string[];
  priorAssignments: Array<{
    id: string;
    status: string;
    coordinatorId: string | null;
    coordinatorName: string;
  }>;
  reschedule?: {
    toDate: string;
    assignmentIds: string[];
    conflicts: PrismEventDecisionRescheduleConflict[];
  };
}

export interface PrismEventDecision {
  id: string;
  eventId: string;
  decision: string;
  reason: string;
  actorId: string;
  actorRole: string;
  actorName: string;
  actorEmail: string | null;
  decidedAt: string;
  priorState: { status: string; eventDate: string };
  financialImpact: Record<string, unknown>;
  assignmentImpact: PrismEventDecisionAssignmentImpact;
  supplierImpact: string;
  idempotencyKey: string | null;
}

export interface PrismArchivedEventSearchHit {
  id: string;
  eventName: string;
  clientName: string;
  eventDate: string;
  venue: string;
  eventType: string;
  archivedAt: string | null;
}

/** PMCM-only logistics completion record. `privateNotes` never leaves PMCM surfaces. */
export interface PrismLogisticsCompletion {
  id: string;
  eventId: string;
  assetReturnsVerified: boolean;
  completionSummary: string;
  privateNotes: string;
  correctionReason: string | null;
  revision: number;
  recordedBy: string;
  recordedAt: string;
}

/** One column of the PMCM archive comparison. Excludes private notes and logistics notes. */
export interface PrismArchiveComparisonRow extends PrismArchivedEventSearchHit {
  actualEndedAt: string | null;
  archiveOverridden: boolean;
  archiveOverrideReason: string | null;
  closeGatesReady: boolean;
  missingCloseGates: string[];
  logisticsRecorded: boolean;
  logisticsRecordedAt: string | null;
  /** New-P1 metrics. Amounts are whole pesos; the rating is the average approved guest feedback (1-5). */
  plannedGuestCount: number | null;
  attendeeCount: number;
  totalCost: number;
  averageGuestRating: number | null;
  urgentIssueCount: number;
  topSuppliers: Array<{ category: string; supplierName: string; rating: number }>;
}

export interface PrismDefenseReadinessAction {
  key: string;
  label: string;
  detail: string;
  status: "done" | "attention" | "blocked";
  targetTab: string;
}

/**
 * Where one step of the event's current stage stands. `todo`: PMCM acts now. `late`: overdue or critical. `waiting`:
 * on the client or a supplier, PMCM can only nudge. `later`: not possible until an earlier step is done.
 */
export type PrismStageChecklistStatus = "done" | "todo" | "late" | "waiting" | "later";

/** One step that finishes the event's current lifecycle stage, opening the workspace tab that owns it. */
export interface PrismStageChecklistItem {
  key: string;
  label: string;
  detail: string;
  status: PrismStageChecklistStatus;
  targetTab: string;
}

/** When the event passed each lifecycle gate, for the stage track; null until it has. */
export interface PrismStageTrackDates {
  acceptedAt: string | null;
  proposalApprovedAt: string | null;
  conformeSignedAt: string | null;
  endedAt: string | null;
}

export interface PrismDefenseReadiness {
  /** The steps that finish the current lifecycle stage, in the order the work happens. */
  checklist: PrismStageChecklistItem[];
  track: PrismStageTrackDates;
  eventId: string;
  eventName: string;
  overallStatus: "ready" | "attention" | "blocked";
  lifecycleStage: PrismLifecycleStage;
  score: number;
  summary: {
    briefingSubmitted: boolean;
    officialFloorplanApproved: boolean;
    quoteRequests: number;
    selectedSuppliers: number;
    coordinatorAssignments: number;
    pendingCoordinatorAcknowledgments: number;
    openLiveOpsItems: number;
    billingStatements: number;
    unpaidMilestones: number;
    guestAttendanceCount: number;
    pendingFeedbackModeration: number;
    closureReady: boolean;
  };
  nextActions: PrismDefenseReadinessAction[];
  liveAiBlocked: boolean;
  deferredScope: string[];
  generatedAt: string;
}

export interface PrismDocument {
  id: string;
  eventId: string;
  type: string;
  fileName: string;
  /** The stored file's own name when the record has one (an issued proposal's PDF is "proposal-v3.pdf"). */
  generatedFileName?: string | null;
  status: string;
  uploadedAt: string;
}

export type PrismFileRequirementStatus =
  | "missing"
  | "pending"
  | "submitted"
  | "generated"
  | "approved"
  | "complete";

export interface PrismSupplierRequirementVersion {
  documentId: string;
  objectId: string;
  fileName: string;
  uploadedAt: string;
  status: string;
  reviewReason?: string;
  /** The last day the stored file is valid, when it has one. */
  expiresAt?: string;
}

/** One selected supplier's fulfilment of a supplier-owned requirement. PMCM-only: suppliers receive their own entry, folded into the item. */
export interface PrismSupplierFileRequirementFulfilment {
  supplierId: string;
  supplierName: string;
  status: PrismFileRequirementStatus;
  overdue: boolean;
  validationStatus?: "accepted" | "rejected";
  uploadedAssetId?: string;
  uploadedObjectId?: string;
  reviewReason?: string;
  versions?: PrismSupplierRequirementVersion[];
}

export interface PrismFileRequirementItem {
  key: string;
  label: string;
  ownerRole: string;
  visibleToRoles: string[];
  sourceWorkflow: string;
  status: PrismFileRequirementStatus;
  /** Whether PMCM treats this file as required; derived items default to required. */
  required: boolean;
  /** ISO timestamp of the PMCM due date, when one is set. */
  dueDate?: string;
  /** True when a required item is still unsatisfied after its due date. */
  overdue: boolean;
  /** `derived` rows come from workflow records; `custom` rows are PMCM-added. */
  origin?: "derived" | "custom";
  /** Persisted PMCM override revision; 0 when PMCM has never edited the item. */
  revision?: number;
  /** Latest linked document validation result, when a document exists. */
  validationStatus?: "accepted" | "rejected";
  /** PMCM-only notes; stripped for every other role. */
  notes?: string;
  /** What the sender should send; shown to them. */
  instructions?: string;
  /** The event type whose file checklist added this request. */
  fromChecklist?: string;
  /** Due this many days before the event; the due date follows the event when it moves. */
  dueOffsetDays?: number;
  uploadedAssetId?: string;
  /** Stored file that currently fulfils a custom requirement, so portals can show the upload beside its requirement. */
  uploadedObjectId?: string;
  reviewReason?: string;
  versions?: PrismSupplierRequirementVersion[];
  /**
   * PMCM-only breakdown for a supplier-owned custom requirement: one entry per selected supplier.
   * When present, the item's top-level status is the aggregate and its upload fields are absent.
   */
  supplierFulfilments?: PrismSupplierFileRequirementFulfilment[];
  /** PMCM-only supplier targets; an empty list means all selected suppliers. */
  targetSupplierIds?: string[];
  generatedDocumentId?: string;
  auditCategory: string;
  detail: string;
}

export interface PrismFileRequirementsMatrix {
  eventId: string;
  items: PrismFileRequirementItem[];
}

export interface PrismFileRequirementTemplate {
  id: string;
  eventType: string;
  requirements: import("../schemas/file-requirement-template-inputs.js").FileRequirementTemplateItemInput[];
  revision: number;
  updatedAt: string;
}

export interface PrismFileRequirementReminder {
  eventId: string;
  key: string;
  reason: "overdue" | "rejected";
  recipient: string;
  idempotencyKey: string;
}

/** FR-97: confirm the venue for a postponed event's new date (or once the date is set). */
export interface PrismVenueConfirmationTask {
  id: string;
  eventId: string;
  decision: "postponed" | "date_to_be_confirmed";
  newEventDate: string | null;
  status: "open" | "confirmed" | "unavailable";
  note: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

/** FR-96: the cancellation financial summary PMCM reviews before recording a cancellation. Whole pesos. */
export interface PrismCancellationSummary {
  eventId: string;
  conformeSigned: boolean;
  contractAmount: number;
  paidAmount: number;
  committedSupplierAmount: number;
  feeMinimum: number;
  feeMaximum: number;
  suggestedFee: number;
}

export interface PrismBriefing {
  eventId: string;
  venue: string;
  venueType?: string | null;
  guestCount: number;
  budgetRange: string;
  serviceRequirements: string[];
  notes: string;
  submittedAt: string;
  confirmedDate?: string | null;
  confirmedStartTime?: string | null;
  confirmedEndTime?: string | null;
  program?: unknown[];
  moodAndStyling?: string;
  stylingBudget?: number | null;
}
