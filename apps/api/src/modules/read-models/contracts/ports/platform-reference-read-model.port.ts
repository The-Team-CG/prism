import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';

export const PLATFORM_REFERENCE_READ_MODEL = Symbol('PLATFORM_REFERENCE_READ_MODEL');

export type PlatformStorageEventScope = {
  id: string;
  archived: boolean;
  coverObjectId: string | null;
  clientName: string;
  clientPortalStatus: string;
  inquiry: { email: string } | null;
  coordinatorAssignments: ReadonlyArray<{
    coordinatorId: string | null;
    coordinator: { userId: string | null; email: string | null } | null;
  }>;
  supplierQuoteRequests: ReadonlyArray<{
    supplierId: string | null;
    status: string;
    supplier: { email: string | null } | null;
  }>;
};

export type PareEventSource = {
  request: {
    id: string;
    eventId: string;
    assignmentStatus: string;
    supplierId: string | null;
    supplierName: string;
    category: string;
    categoryId: string | null;
    supplierTier: string | null;
  };
  event: {
    id: string;
    eventDate: Date;
    eventName: string;
    clientName: string;
  };
  selectedQuotes: Array<{ requestId: string | null; amount: number | null }>;
  budgetAmount: number | null;
  latestBriefingRequirements: unknown;
};

export type PareSupplierCandidateSource = {
  id: string;
  name: string;
  tier: string;
  serviceInclusions: string;
  performanceNotes: string;
  reviewRatings: number[];
  confirmedOnEvent: boolean;
  eventQuoteAmount: number | null;
};

export type AiInquiryTriageSource = {
  id: string;
  status: string;
  eventType: string;
  clientType: string;
  eventDate: Date;
  hasOrganization: boolean;
  source: string;
  referralDetails: string;
  message: string;
  duplicateInquiryCount: number;
  previouslyDeclined: boolean;
};

export type AiProposalEventSource = {
  id: string;
  eventName: string;
  eventType: string;
  eventDate: Date;
  archived: boolean;
  clientPortalStatus: string;
};

export type ClientMessageTriggerFacts = {
  event: AiProposalEventSource & { proposalClientStatus: string; floorPlanStatus: string; floorPlanSubmittedAt: Date | null; clientEmail: string };
  latestIssuedProposal: { versionNumber: number; issuedAt: Date } | null;
  oldestUnsignedAddendum: { versionNumber: number; sentAt: Date } | null;
  nextUnpaidMilestone: { label: string; remainingBalance: number; dueDate: Date } | null;
};

export type AiAdvisoryFacts = {
  event: { eventType: string; eventDate: Date; status: string };
  briefing: { guestCount: number; venueType: string | null; moodAndStyling: string; budgetRange: string; stylingBudget: number | null } | null;
  openChecks: Array<{ title: string; severity: string; evidence: unknown; remediation: string }>;
  insight: { dimensions: unknown; risks: unknown; supplierNotes: unknown; financialSummary: unknown } | null;
  checkedInGuests: number;
  clientRating: number | null;
};

export type EventDayCopilotFacts = {
  eventType: string;
  operatorCoordinatorIds: string[];
  suppliers: Array<{ category: string; eventDayStatus: string; ingressAt: Date | null }>;
  openTasks: Array<{ title: string; priority: string; assignedRole: string; dueAt: Date | null }>;
  attendance: Array<{ attendanceStatus: string }>;
  checkedIn: number;
  checkedInLastHour: number;
  expectedGuests: number | null;
  openIssues: Array<{ title: string; severity: string; createdAt: Date; slaDueAt: Date | null }>;
};

export type OperationsAssistantFacts = {
  eventType: string;
  eventDate: Date;
  phase: string;
  guestCount: number | null;
  proposalStatus: string;
  floorPlanStatus: string;
  suppliersRequested: number;
  suppliersConfirmed: number;
  openTasks: number;
  overdueTasks: number;
  openIssues: number;
  openComplianceItems: number;
  outstandingBalance: number;
  checkedInGuests: number;
};

export type PlatformPrivacyConsentFact = {
  privacyConsentAccepted: boolean;
  privacyNoticeVersion: string;
  marketingConsentAccepted: boolean;
};

export type PlatformPrivacyEventInventory = {
  id: string;
  eventName: string;
  clientName: string;
  inquiryId: string;
  eventDate: Date;
  inquiry: PlatformPrivacyConsentFact | null;
  guestCheckIns: PlatformPrivacyConsentFact[];
  guestFeedback: PlatformPrivacyConsentFact[];
  guestRosterEntryCount: number;
  guestFeedbackMedia: PlatformPrivacyConsentFact[];
  billingStatementCount: number;
  paymentRecordCount: number;
};

export type PlatformPrivacyInventory = {
  events: PlatformPrivacyEventInventory[];
  approvalRequests: PlatformPrivacyConsentFact[];
};

export interface PlatformReferenceReadModel {
  findStorageEventScope(eventId: string, transaction?: PrismTransactionContext): Promise<PlatformStorageEventScope | null>;
  findClientEventIds(clientEmail: string): Promise<string[]>;
  findFileRequirementVisibility(eventId: string): Promise<Record<string, string[]>>;
  supplierMayUploadRequirement(eventId: string, key: string, supplierId: string): Promise<boolean>;
  findStoredObjectRequirementBindings(eventId: string, objectIds: readonly string[]): Promise<Array<{ objectId: string; documentType: string }>>;
  findEventReference(eventId: string): Promise<{ id: string } | null>;
  findPrivacyInventory(input?: { eventId?: string }): Promise<PlatformPrivacyInventory>;
  findPareEventSource(requestId: string): Promise<PareEventSource | null>;
  findPareSupplierCandidates(input: { category: string; withdrawnSupplierId: string; withdrawnSupplierName: string; eventId: string }): Promise<PareSupplierCandidateSource[]>;
  findInquiryTriageSource(inquiryId: string): Promise<AiInquiryTriageSource | null>;
  findNewInquiryIdsSince(since: Date, limit: number): Promise<string[]>;
  findProposalDraftEventSource(eventId: string): Promise<AiProposalEventSource | null>;
  findClientMessageTriggerFacts(eventId: string): Promise<ClientMessageTriggerFacts | null>;
  findAiAdvisoryFacts(eventId: string): Promise<AiAdvisoryFacts | null>;
  findEventDayCopilotFacts(eventId: string, now: Date): Promise<EventDayCopilotFacts | null>;
  findOperationsAssistantFacts(eventId: string, now: Date): Promise<OperationsAssistantFacts | null>;
  findApprovedTrustRecipientEmail(): Promise<string | null>;
  findApprovedPmcmOperator(userId: string): Promise<{ id: string; name: string } | null>;
}
