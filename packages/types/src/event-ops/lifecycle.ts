import type { PrismAccountInvitationOutcome, PrismProjectLike, PrismUserRole } from "./core.js";
import type { FloorplanSceneDocument } from "../schemas/floorplan-scene.js";
import type { PrismInquiryStructuredDetails } from "../schemas/inquiry-details.js";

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

export interface PrismInquiry extends Partial<PrismInquiryStructuredDetails> {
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
  editToken?: string;
  editableUntil?: string;
  waitingForClientSince?: string | null;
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
  disabledModules?: Array<"floorplans" | "games" | "venue_scouting" | "accreditation" | "logistics" | "client_owned_suppliers">;
  clientName: string;
  eventName: string;
  eventDate: string;
  eventType?: string;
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

export interface PrismArchiveComparisonRow extends PrismArchivedEventSearchHit {
  actualEndedAt: string | null;
  archiveOverridden: boolean;
  archiveOverrideReason: string | null;
  closeGatesReady: boolean;
  missingCloseGates: string[];
  logisticsRecorded: boolean;
  logisticsRecordedAt: string | null;
  plannedGuestCount: number | null;
  attendeeCount: number;
  totalCost: number;
  averageGuestRating: number | null;
  urgentIssueCount: number;
  topSuppliers: Array<{ category: string; supplierName: string; rating: number }>;
}

export interface PrismDocument {
  id: string;
  eventId: string;
  type: string;
  fileName: string;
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
  expiresAt?: string;
}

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
  required: boolean;
  dueDate?: string;
  overdue: boolean;
  origin?: "derived" | "custom";
  revision?: number;
  validationStatus?: "accepted" | "rejected";
  notes?: string;
  instructions?: string;
  fromChecklist?: string;
  dueOffsetDays?: number;
  uploadedAssetId?: string;
  uploadedObjectId?: string;
  reviewReason?: string;
  versions?: PrismSupplierRequirementVersion[];
  supplierFulfilments?: PrismSupplierFileRequirementFulfilment[];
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
