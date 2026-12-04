import type { PrismAiSuggestionCard } from "../schemas/ai-actions.js";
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

export interface PrismPmcmReference {
  events: PrismEvent[];
  inquiries: PrismInquiry[];
  users: PrismUser[];
  suppliers: PrismSupplier[];
  supplierCategories: PrismSupplierCategory[];
  coordinators: PrismCoordinator[];
  coordinatorAssignments: PrismCoordinatorAssignment[];
  complianceRules: PrismComplianceRule[];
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
  confirmedSupplierCount: number;
}

export type PrismOcularVisitStatus = "requested" | "scheduled" | "completed" | "waived";

export interface PrismClientOcularVisit {
  eventId: string;
  status: PrismOcularVisitStatus;
  clientNote: string | null;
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
  auditLogs: PrismAuditLog[];
  notificationLogs: PrismNotificationLog[];
  pagination: PrismCursorPageInfo;
  clientEventTimelines: PrismClientEventTimeline[];
  ocularVisits?: PrismClientOcularVisit[];
  billingDisputes?: PrismClientBillingDispute[];
  archivedEvents?: PrismEvent[];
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

export interface PrismSupplierReadinessConcern {
  kind: PrismSupplierReadinessConcernKind;
  message: string;
  at: string | null;
}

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
  eventDate?: string | null;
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
  pmcmContacts: PrismEventPmcmContact[];
}

export interface PrismPmcmSupplierReadinessReview {
  verificationNotes: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  readinessNotes: string;
}

export interface PrismPmcmSupplierReadinessItem extends PrismSupplierReadinessItem {
  quoteLocked: boolean;
  pmcmReview: PrismPmcmSupplierReadinessReview;
}

export interface PrismPmcmSupplierReadinessBoard {
  generatedAt: string;
  eventId: string;
  counts: Record<PrismCommandInboxSeverity, number>;
  items: PrismPmcmSupplierReadinessItem[];
}

export interface PrismSupplierGap {
  categoryId: string;
  categoryName: string;
  eventDate: string;
  tier1Available: number;
  tier2Available: number;
  tier1Capable: number;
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
  | "addendum"
  | "suggestion"
  | "done_for_you";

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
  suggestion?: PrismAiSuggestionCard;
}

export interface PrismPmcmEventAttention {
  eventId: string;
  counts: Record<PrismCommandInboxSeverity, number>;
  top: PrismCommandInboxItem[];
  total: number;
}

export interface PrismPmcmEventAttentionList {
  generatedAt: string;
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

export type PrismClientActionStage = "needs_client" | "with_pmcm" | "to_review" | "done";

export interface PrismProposalDecider {
  name: string;
  isYou: boolean;
}

export type PrismClientDecisionFacts =
  | {
      kind: "proposal";
      versionNumber: number;
      changeNote: string;
      revisionsLeft: number;
      decider: PrismProposalDecider;
    }
  | {
      kind: "addendum";
      addendumId: string;
      versionNumber: number;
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
  decidedAt?: string | null;
  decision?: PrismClientDecisionFacts;
}

export interface PrismClientActionCenter {
  generatedAt: string;
  counts: Record<PrismCommandInboxSeverity, number>;
  items: PrismClientActionItem[];
}
