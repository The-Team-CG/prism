import type { PrismUser } from "./core.js";
import type {
  PrismBriefing,
  PrismDocument,
  PrismEvent,
  PrismFloorPlanDraft,
  PrismInquiry,
} from "./lifecycle.js";
import type {
  PrismSupplier,
  PrismSupplierCategory,
  PrismSupplierQuote,
  PrismSupplierQuoteRequest,
} from "./commercial.js";
import type {
  PrismCoordinator,
  PrismCoordinatorAssignment,
  PrismCoordinatorCoverage,
  PrismCoordinatorRoleRequirement,
  PrismRegistrationPlatform,
} from "./operations.js";
import type {
  PrismAdditionalBilling,
  PrismBillingCorrection,
  PrismBillingDispute,
  PrismBillingSource,
  PrismBillingStatement,
  PrismClientBillingDispute,
  PrismComplianceCheck,
  PrismComplianceRisk,
  PrismComplianceRule,
  PrismComplianceRun,
  PrismEventInsight,
  PrismPaymentMilestone,
  PrismPaymentRecord,
  PrismPostEventDocument,
} from "./compliance-billing.js";
import type { PrismAuditLog, PrismNotificationLog } from "./trust.js";

export interface PrismApprovedClientAccount {
  id: string;
  name: string;
  email: string;
}

export interface PrismEventClientAccess {
  eventId: string;
  primaryContact: { name: string; email: string };
  secondaryContacts: PrismApprovedClientAccount[];
}

export interface PrismClientSharedFloorplanEvent {
  eventId: string;
  eventName: string;
  eventDate: string;
}

export type PrismClientFloorplanSnapshotType = "submitted" | "approved";

export interface PrismClientSharedFloorplanEntry {
  eventId: string;
  eventName: string;
  eventDate: string;
  draftId: string;
  draftName: string;
  draftStatus: string;
  availableSnapshots: PrismClientFloorplanSnapshotType[];
}

export interface PrismCursorPageInfo {
  nextCursor: string | null;
  hasMore: boolean;
  totalCount: number;
}

export interface PrismEventPage {
  items: PrismEvent[];
  pagination: PrismCursorPageInfo;
}

/**
 * What every PMCM screen needs besides its own scoped read: the event switcher, the inquiry behind each event,
 * the people, directories and rules screens choose from, and each event's outstanding balance. Events carry no
 * floor-plan drafts here; each event's drafts come from its workspace. Replaces the whole-system dashboard.
 */
export interface PrismPmcmReference {
  events: PrismEvent[];
  inquiries: PrismInquiry[];
  users: PrismUser[];
  suppliers: PrismSupplier[];
  supplierCategories: PrismSupplierCategory[];
  coordinators: PrismCoordinator[];
  coordinatorAssignments: PrismCoordinatorAssignment[];
  complianceRules: PrismComplianceRule[];
  /** Remaining balance across each event's current payment milestones, keyed by event id. */
  outstandingBalanceByEvent: Record<string, number>;
}

export type PrismClientTimelineMilestoneKey =
  | "conforme_signed"
  | "proposal_accepted"
  | "floor_plan_approved"
  | "balance_payment_due"
  | "event_date";

export type PrismClientTimelineMilestoneStatus = "completed"
  | "current"
  | "pending";

export interface PrismClientTimelineMilestone<
  Key extends PrismClientTimelineMilestoneKey = PrismClientTimelineMilestoneKey,
> {
  key: Key;
  date: string | null;
  status: PrismClientTimelineMilestoneStatus;
}

export interface PrismClientEventTimeline {
  eventId: string;
  milestones: [
    PrismClientTimelineMilestone<"conforme_signed">,
    PrismClientTimelineMilestone<"proposal_accepted">,
    PrismClientTimelineMilestone<"floor_plan_approved">,
    PrismClientTimelineMilestone<"balance_payment_due">,
    PrismClientTimelineMilestone<"event_date">,
  ];
  /** How many suppliers PMCM has booked for the event. Names, quotes and amounts stay internal. */
  confirmedSupplierCount: number;
}

export type PrismOcularVisitStatus = "requested" | "scheduled" | "completed" | "waived";

export interface PrismClientOcularVisit {
  eventId: string;
  status: PrismOcularVisitStatus;
  clientNote: string | null;
  /** Free-text note PMCM wrote when booking the visit; clients can read it. */
  scheduleNote: string | null;
  requestedAt: string | null;
  scheduledAt: string | null;
}

export interface PrismPmcmOcularVisit extends PrismClientOcularVisit {
  completedAt: string | null;
  waiverReason: string | null;
  waivedAt: string | null;
  waivedBy: string | null;
}

/** A PMCM coordinator on one event, by name only: who the client or a booked supplier meets onsite. */
export interface PrismEventPmcmContact {
  eventId: string;
  coordinatorName: string;
}

export type PrismClientWorkspace = {
  users: PrismUser[];
  inquiries: PrismInquiry[];
  events: PrismEvent[];
  documents: PrismDocument[];
  briefings: PrismBriefing[];
  supplierQuotes: PrismSupplierQuote[];
  coordinatorAssignments: PrismCoordinatorAssignment[];
  complianceChecks: PrismComplianceCheck[];
  billingStatements: PrismBillingStatement[];
  paymentMilestones: PrismPaymentMilestone[];
  postEventDocuments: PrismPostEventDocument[];
  floorPlanDrafts: PrismFloorPlanDraft[];
  /** The client's own event activity and notifications. */
  auditLogs: PrismAuditLog[];
  notificationLogs: PrismNotificationLog[];
  pagination: PrismCursorPageInfo;
  clientEventTimelines: PrismClientEventTimeline[];
  ocularVisits?: PrismClientOcularVisit[];
  /** Client-safe dispute status on the client's own statements; PMCM reasons and resolver notes are never included. */
  billingDisputes?: PrismClientBillingDispute[];
  /** The client's own archived events for read-only history and closeout; never part of active workspace data. */
  archivedEvents?: PrismEvent[];
  /**
   * Who at PMCM coordinates each of the client's events: the name only, for assignments still in force. Staff records,
   * attendance and replacement details stay internal.
   */
  pmcmContacts?: PrismEventPmcmContact[];
};

export interface PrismBillingWorkspace {
  events: PrismEvent[];
  billingSources: PrismBillingSource[];
  billingStatements: PrismBillingStatement[];
  paymentMilestones: PrismPaymentMilestone[];
  paymentRecords: PrismPaymentRecord[];
  billingCorrections?: PrismBillingCorrection[];
  billingDisputes?: PrismBillingDispute[];
  additionalBillings?: PrismAdditionalBilling[];
}

export interface PrismSupplierWorkspace {
  supplier: PrismSupplier;
  quoteRequests: PrismSupplierQuoteRequest[];
  supplierQuotes: PrismSupplierQuote[];
}

/** Setup progress derived from the supplier's event-day status and the late-ingress threshold. */
export type PrismSupplierReadinessSetupStatus =
  | "not_started"
  | "late"
  | "arrived"
  | "ready"
  | "complete";

export type PrismSupplierReadinessConcernKind =
  | "schedule_change_request"
  | "event_day_note"
  | "contract_correction";

/** Open, supplier-visible concern on one assignment. PMCM-only review notes are never concerns. */
export interface PrismSupplierReadinessConcern {
  kind: PrismSupplierReadinessConcernKind;
  message: string;
  at: string | null;
}

/** Ingress/egress window and the supplier's acknowledgment of the current schedule revision. */
export interface PrismSupplierReadinessSchedule {
  ingressAt: string;
  egressAt: string;
  location: string;
  status: string;
  revision: number;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  changeRequestNote: string | null;
  changeRequestedAt: string | null;
}

export interface PrismSupplierReadinessItem {
  id: string;
  requestId: string;
  eventId: string;
  eventName?: string | null;
  clientName?: string | null;
  /** Event calendar date (YYYY-MM-DD). Confidential bids keep the date while the event name and client stay masked. */
  eventDate?: string | null;
  /** The event's type and chosen cover, for the booking card; both are withheld while the bid is confidential. */
  eventType?: string | null;
  coverObjectId?: string | null;
  supplierId?: string | null;
  supplierName: string;
  category: string;
  quoteStatus: string;
  assignmentStatus?: string;
  readinessStatus?: string;
  contractStatus: "missing" | "submitted" | "accepted" | "changes_requested";
  eventDayStatus?: string;
  verificationStatus?: string;
  schedule: PrismSupplierReadinessSchedule | null;
  /** True once ingress passed the late-ingress grace window without an arrival report (same rule as the late sweep). */
  ingressLate: boolean;
  setupStatus: PrismSupplierReadinessSetupStatus;
  concerns: PrismSupplierReadinessConcern[];
  priority: PrismCommandInboxSeverity;
  dueAt?: string | null;
}

export interface PrismSupplierReadinessBoard {
  generatedAt: string;
  supplier: PrismSupplier;
  counts: Record<PrismCommandInboxSeverity, number>;
  items: PrismSupplierReadinessItem[];
  /** The coordinators on the supplier's selected bookings, by name only; none for a bid still kept confidential. */
  pmcmContacts: PrismEventPmcmContact[];
}

/** PMCM-only review detail; never part of the supplier projection. */
export interface PrismPmcmSupplierReadinessReview {
  verificationNotes: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  readinessNotes: string;
}

export interface PrismPmcmSupplierReadinessItem extends PrismSupplierReadinessItem {
  /** A quote is selected (locked) for this request. Drives the category-gap hard block. */
  quoteLocked: boolean;
  pmcmReview: PrismPmcmSupplierReadinessReview;
}

export interface PrismPmcmSupplierReadinessBoard {
  generatedAt: string;
  eventId: string;
  counts: Record<PrismCommandInboxSeverity, number>;
  items: PrismPmcmSupplierReadinessItem[];
}

/** FR-63: a requested category with no selected booking and no available Tier 1 or Tier 2 supplier on the event date. */
export interface PrismSupplierGap {
  categoryId: string;
  categoryName: string;
  eventDate: string;
  tier1Available: number;
  tier2Available: number;
  /** FR-16: free Tier 1 suppliers rated for this event's scale. */
  tier1Capable: number;
  /** FR-16: Tier 2 is offered only when no free Tier 1 supplier can serve the event. */
  tier2EscalationAllowed: boolean;
  eventScale: "small" | "medium" | "large" | null;
  gap: boolean;
  acknowledgement: { reason: string; acknowledgedBy: string; acknowledgedAt: string } | null;
}

export type PrismCommandInboxSeverity = "critical"
  | "warning"
  | "attention"
  | "info";

export type PrismCommandInboxKind =
  | "inquiry"
  | "conforme"
  | "briefing"
  | "billing"
  | "document"
  | "floorplan"
  | "approval"
  | "supplier"
  | "coordinator"
  | "closure"
  | "live_ops"
  | "change_request"
  | "feedback"
  | "addendum";

export interface PrismCommandInboxItem {
  id: string;
  kind: PrismCommandInboxKind;
  severity: PrismCommandInboxSeverity;
  label: string;
  description: string;
  status: string;
  eventId?: string | null;
  eventName?: string | null;
  clientName?: string | null;
  dueAt?: string | null;
  createdAt?: string | null;
  href?: string;
}

/** One event's share of the PMCM Inbox: the same items, so an event card and the Inbox always agree. */
export interface PrismPmcmEventAttention {
  eventId: string;
  counts: Record<PrismCommandInboxSeverity, number>;
  /** The event's most urgent items, most urgent first; at most three. */
  top: PrismCommandInboxItem[];
  total: number;
}

export interface PrismPmcmEventAttentionList {
  generatedAt: string;
  /** Events with at least one Inbox item; an event that is not listed has nothing waiting. */
  items: PrismPmcmEventAttention[];
}

export interface PrismPmcmCommandInbox {
  generatedAt: string;
  summary: {
    activeEvents: number;
    pendingInquiries: number;
    pendingApprovals: number;
  };
  page: {
    index: number;
    size: number;
    hasMore: boolean;
  };
  counts: Record<PrismCommandInboxSeverity, number>;
  items: PrismCommandInboxItem[];
}

export interface PrismPmcmEventWorkspace {
  event: PrismEvent;
  documents: PrismDocument[];
  briefings: PrismBriefing[];
  supplierQuoteRequests: PrismSupplierQuoteRequest[];
  supplierQuotes: PrismSupplierQuote[];
  coordinatorAssignments: PrismCoordinatorAssignment[];
  coordinatorCoverage?: PrismCoordinatorCoverage[];
  complianceChecks: PrismComplianceCheck[];
  complianceRuns?: PrismComplianceRun[];
  complianceRisks?: PrismComplianceRisk[];
  billingSources: PrismBillingSource[];
  billingStatements: PrismBillingStatement[];
  paymentMilestones: PrismPaymentMilestone[];
  paymentRecords: PrismPaymentRecord[];
  billingCorrections?: PrismBillingCorrection[];
  billingDisputes?: PrismBillingDispute[];
  additionalBillings?: PrismAdditionalBilling[];
  postEventDocuments: PrismPostEventDocument[];
  eventInsights: PrismEventInsight[];
  floorPlanDrafts: PrismFloorPlanDraft[];
  auditLogs: PrismAuditLog[];
  notificationLogs: PrismNotificationLog[];
  registrationPlatform: PrismRegistrationPlatform | null;
  ocularVisit?: PrismPmcmOcularVisit | null;
}

/**
 * Who moves a client action next. `needs_client`: the client must act. `with_pmcm`: the client already acted and PMCM
 * has it. `to_review`: nothing to do, but there is news to read. `done`: settled; kept briefly as recent history.
 */
export type PrismClientActionStage = "needs_client" | "with_pmcm" | "to_review" | "done";

/** The person who can approve or send back an event's proposal: the primary contact on its inquiry. */
export interface PrismProposalDecider {
  name: string;
  isYou: boolean;
}

/** The facts a client needs to make a decision, by what is being decided. */
export type PrismClientDecisionFacts =
  | {
      kind: "proposal";
      versionNumber: number;
      /** PMCM's note on what changed in this version; empty for the first version. */
      changeNote: string;
      revisionsLeft: number;
      decider: PrismProposalDecider;
    }
  | {
      kind: "addendum";
      addendumId: string;
      versionNumber: number;
      /** Change to the contract amount in pesos once the addendum takes effect; negative lowers it. */
      financialDelta: number;
    };

export interface PrismClientActionItem {
  id: string;
  stage: PrismClientActionStage;
  kind: Extract<
    PrismCommandInboxKind,
    "briefing"
    | "conforme"
    | "billing"
    | "document"
    | "floorplan"
    | "approval"
    | "closure"
    | "feedback"
    | "change_request"
    | "addendum"
  >;
  priority: PrismCommandInboxSeverity;
  label: string;
  description: string;
  status: string;
  eventId: string;
  eventName: string;
  dueAt?: string | null;
  href?: string;
  /** When a `done` item was settled. */
  decidedAt?: string | null;
  decision?: PrismClientDecisionFacts;
}

export interface PrismClientActionCenter {
  generatedAt: string;
  counts: Record<PrismCommandInboxSeverity, number>;
  items: PrismClientActionItem[];
}
