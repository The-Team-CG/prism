import type { PrismAddendumConformeTraceReference } from "../conforme-signing.js";
import type { PrismFileRequirementsMatrix } from "./lifecycle.js";
import type { PaymentMethod } from "../schemas/payment-details.js";
import type { BillingDiscrepancySeverity } from "../schemas/session-commercial-inputs.js";
import type { PaymentReceiptStatus } from "../schemas/payment-receipt-inputs.js";
import type {
  PrismPaymentAllocationTarget,
  PrismPaymentReceipt,
  PrismPaymentReceiptAllocation,
  PrismPaymentReceiptEvidence,
  PrismPaymentRefund,
} from "../schemas/payment-receipt-reads.js";

export type { PrismPaymentAllocationTarget, PrismPaymentReceipt, PrismPaymentReceiptAllocation, PrismPaymentReceiptEvidence, PrismPaymentRefund };
export type PrismPaymentReceiptStatus = PaymentReceiptStatus;

export interface PrismBillingLineItem {
  label: string;
  amount: number;
  addendumId?: string;
  addendumConforme?: PrismAddendumConformeTraceReference;
}

export interface PrismComplianceCheck {
  id: string;
  eventId: string;
  ruleId?: string | null;
  layer: "Must-Fix" | "Should-Fix" | "Advisory";
  severity?: string;
  phase?: string;
  conditionKey?: string;
  title: string;
  status: "open" | "resolved" | "overridden";
  note: string;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  overrideReason?: string | null;
  overrideAt?: string | null;
  overrideBy?: string | null;
  evaluationStatus: "satisfied" | "not_satisfied" | "not_applicable";
  evidence: string[];
  definitionStatus: "DERIVED" | "PROVISIONAL" | string;
  remediation: string;
  runId?: string | null;
}

export interface PrismComplianceRun {
  id: string;
  eventId: string;
  phase: string;
  trigger: "manual" | "scheduled" | "state_change" | string;
  status: "running" | "completed" | "failed" | string;
  startedAt: string;
  completedAt?: string | null;
  ruleCount: number;
  createdAt: string;
  checks?: PrismComplianceCheck[];
}

export interface PrismComplianceRisk {
  id: string;
  eventId: string;
  phase: string;
  ruleId?: string | null;
  title: string;
  severity: "low" | "medium" | "high" | "critical" | string;
  likelihood?: "low" | "medium" | "high" | null;
  impact?: "low" | "medium" | "high" | null;
  owner: string;
  mitigation: string;
  status: "open" | "mitigated" | "accepted" | "closed" | string;
  source: "rule" | "pmcm" | string;
  closedAt?: string | null;
  closedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  history: Array<{
    id: string;
    action: string;
    actor: string;
    reason: string;
    createdAt: string;
  }>;
}

export interface PrismComplianceRule {
  id: string;
  eventId?: string | null;
  eventType: string;
  phase: string;
  severity: string;
  layer: "Must-Fix" | "Should-Fix" | "Advisory" | string;
  conditionKey: string;
  title: string;
  note: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  definitionStatus?: "DERIVED" | "PROVISIONAL" | string;
  remediation?: string;
  phaseApplicability?: string[];
}

export interface PrismBillingSource {
  id: string;
  eventId: string;
  sourceType: string;
  sourceLabel: string;
  sourceDocumentId?: string | null;
  lineItems: PrismBillingLineItem[];
  paymentSchedule: Array<{
    label: string;
    percentage: number;
    amount?: number;
    dueDate?: string;
  }>;
  totalAmount: number;
  status: "draft" | "approved" | string;
  approvedAt?: string | null;
  approvedBy?: string | null;
  approvalNotes: string;
  paymentTermsPolicyState?:
    | "standard"
    | "repeat_client_override"
    | "pending_owner_decision"
    | string;
  paymentTermsOverrideReason?: string | null;
  paymentTermsApprovedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrismBillingStatement {
  id: string;
  eventId: string;
  sourceId?: string | null;
  supersedesStatementId?: string | null;
  number: string;
  clientName: string;
  clientContact: string;
  eventName: string;
  eventDate?: string | null;
  lineItems: PrismBillingLineItem[];
  paymentSchedule: Array<{
    label: string;
    percentage: number;
    amount: number;
    dueDate?: string;
  }>;
  paymentMethods: Array<{ label: string; details: string }>;
  totalAmount: number;
  documentId?: string | null;
  pdfUrl: string;
  storageKey?: string;
  storageObjectId?: string | null;
  storageState?: "stored" | "failed" | "pending" | string;
  status: string;
  sentAt?: string | null;
  generatedAt: string;
}

export interface PrismBillingCorrection {
  id: string;
  eventId: string;
  statementId: string;
  replacementStatementId?: string | null;
  reason: string;
  severity: BillingDiscrepancySeverity;
  correctedTotalAmount?: number | null;
  status: string;
  requestedBy: string;
  requestedById?: string | null;
  resolvedBy?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface PrismBillingDispute {
  id: string;
  eventId: string;
  statementId: string;
  milestoneId?: string | null;
  amount: number;
  reason: string;
  severity: BillingDiscrepancySeverity;
  status: string;
  raisedBy: string;
  resolvedBy?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface PrismClientBillingDispute {
  id: string;
  eventId: string;
  statementId: string;
  milestoneId?: string | null;
  amount: number;
  severity: BillingDiscrepancySeverity;
  status: string;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface PrismAdditionalBilling {
  id: string;
  eventId: string;
  urgentIssueId: string | null;
  addendumId: string | null;
  description: string;
  amount: number;
  status: "pending" | "waived" | "billed";
  createdBy: string;
  waiverReason?: string | null;
  waivedBy?: string | null;
  createdAt: string;
  waivedAt?: string | null;
}

export interface PrismPaymentRecord {
  id: string;
  eventId: string;
  milestoneId: string;
  amountReceived: number;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber: string;
  recordedAt: string;
  receiptId: string;
  reversesRecordId?: string | null;
}

export interface PrismFinancialCategoryLine {
  category: string;
  estimatedPrice: number;
  committedCost: number;
  actualCost: number;
  expectedMargin: number;
}

export interface PrismEventFinancialSummary {
  eventId: string;
  eventName: string;
  generatedAt: string;
  price: {
    estimated: number | null;
    estimateStatus: "draft" | "approved" | null;
    billed: number | null;
    statementNumber: string | null;
  };
  collections: {
    scheduled: number;
    received: number;
    credit: number;
    outstanding: number;
    overdue: number;
    verifiedReceived: number;
    unverifiedReceived: number;
    unapplied: number;
  };
  costs: {
    committed: number;
    scheduled: number;
    actual: number;
    toPay: number;
  };
  margin: {
    expected: number | null;
    basis: "statement" | "estimate" | null;
    cashToDate: number;
  };
  categories: PrismFinancialCategoryLine[];
  notes: string[];
}

export interface PrismStatementOfAccountLine {
  id: string;
  date: string;
  kind: "payment" | "credit" | "refund";
  description: string;
  method: string;
  reference: string;
  amount: number;
  reversed: boolean;
}

export type PrismPaymentSubmissionState = "checking" | "accepted" | "not_accepted";

export interface PrismPaymentSubmission {
  id: string;
  amount: number;
  paidDate: string;
  method: string;
  reference: string;
  state: PrismPaymentSubmissionState;
  reason: string | null;
  forPayment: string | null;
  unapplied: number;
  fromClient: boolean;
  hasProof: boolean;
}

export interface PrismStatementMilestone {
  id: string;
  label: string;
  dueDate: string;
  amount: number;
  paid: number;
  remaining: number;
  status: string;
  checking: number;
  disputed: number;
  settledOn: string | null;
}

export interface PrismStatementOfAccount {
  eventId: string;
  eventName: string;
  generatedAt: string;
  available: boolean;
  statementNumber: string | null;
  billed: number;
  received: number;
  refunded: number;
  creditHeld: number;
  balance: number;
  disputedOnStatement: number;
  milestones: PrismStatementMilestone[];
  payTo: PaymentMethod[];
  payToChangedSinceIssued: boolean;
  submissions: PrismPaymentSubmission[];
  lines: PrismStatementOfAccountLine[];
}

export interface PrismPaymentMilestone {
  overdue?: boolean;
  supersededAt?: string | null;
  id: string;
  eventId: string;
  label: string;
  percentage: number;
  amount: number;
  amountPaid: number;
  remainingBalance: number;
  dueDate: string;
  status: string;
  history: PrismPaymentRecord[];
}

export interface PrismPostEventDocument {
  id: string;
  eventId: string;
  title: string;
  status: string;
}

export interface PrismCloseGate {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PrismCloseGates {
  eventId: string;
  ready: boolean;
  gates: PrismCloseGate[];
  missingKeys: string[];
  matrix?: PrismFileRequirementsMatrix;
}

export interface PrismWrapUpSection {
  status: "pending" | "complete" | "blocked";
  evidence: string;
  completedAt: string | null;
}

export interface PrismWrapUpBillingDraftItem {
  label: string;
  amount: number;
  note: string;
}

export interface PrismWrapUpBillingDraftSection extends PrismWrapUpSection {
  items: PrismWrapUpBillingDraftItem[];
}

export interface PrismWrapUpSupplierEgressSummary {
  confirmedSuppliers: number;
  leftSite: number;
  outstanding: string[];
}

export interface PrismEventWrapUp {
  id: string;
  eventId: string;
  mode: "full" | "quick";
  status: "pending" | "complete";
  activatedAt: string;
  deadlineAt: string;
  twelveHourReminderAt: string | null;
  twentyFourHourReminderAt: string | null;
  requiredItems: Record<string, boolean>;
  sections: {
    logistics: PrismWrapUpSection;
    issues: PrismWrapUpSection;
    feedback: PrismWrapUpSection;
    supplierEgress: PrismWrapUpSection;
    billingDraft: PrismWrapUpBillingDraftSection;
  };
  supplierEgressSummary?: PrismWrapUpSupplierEgressSummary;
  clientAcknowledgedAt: string | null;
  acknowledgementRecordedBy: string | null;
  acknowledgementSource: "pmcm_recorded" | "client";
  clientAcknowledgementNote: string;
  completedAt: string | null;
  completedBy: string | null;
}

export interface PrismEventInsight {
  id: string;
  eventId: string;
  summary: string;
  highlights: string[];
  risks: Array<{ title: string; severity: string; status: string }>;
  supplierNotes: Array<{
    supplierId: string;
    rating: number;
    notes: string;
    reviewedBy: string;
  }>;
  financialSummary: {
    billingCount?: number;
    totalBilled?: number;
    amountPaid?: number;
    outstandingAmount?: number;
  };
  documentSummary: {
    total?: number;
    submitted?: number;
    pendingPostEventDocuments?: number;
  };
  feedbackSummary: {
    feedbackDocuments?: number;
    supplierReviews?: number;
    clientFeedbackSubmitted?: boolean;
  };
  dimensions: Record<
    string,
    {
      status: "evidence" | "pending" | "blocked";
      summary: string;
      evidence: string[];
    }
  >;
  privateNotes: string;
  generatedAt: string;
  updatedAt: string;
}

export type PrismFinanceDeskItemKind =
  | "client_overdue"
  | "verify_payment"
  | "apply_money"
  | "dispute"
  | "correction"
  | "supplier_overdue"
  | "supplier_due_soon"
  | "approve_source"
  | "send_statement";

export interface PrismFinanceDeskItem {
  id: string;
  kind: PrismFinanceDeskItemKind;
  severity: "critical" | "warning" | "info";
  eventId: string | null;
  eventName: string | null;
  title: string;
  detail: string;
  amount: number;
  date: string | null;
  href: string;
  arrivedAt: string | null;
  receiptId?: string;
  milestoneId?: string;
}

export interface PrismFinanceDeskEvent {
  eventId: string;
  eventName: string;
  eventDate: string | null;
  clientName: string;
  statementNumber: string | null;
  statementSent: boolean;
  billed: number;
  paid: number;
  checking: number;
  balance: number;
  overdue: number;
  milestones: PrismStatementMilestone[];
}

export interface PrismFinanceDeskPayout {
  id: string;
  eventId: string;
  eventName: string;
  supplierName: string;
  label: string;
  amount: number;
  released: number;
  dueDate: string | null;
  status: string;
}

export interface PrismFinanceDesk {
  generatedAt: string;
  totals: {
    clientOverdue: number;
    clientDueSoon: number;
    toVerify: number;
    toVerifyCount: number;
    unapplied: number;
    openDisputes: number;
    pendingCorrections: number;
    supplierOverdue: number;
    supplierDueSoon: number;
  };
  queue: PrismFinanceDeskItem[];
  events: PrismFinanceDeskEvent[];
  payouts: PrismFinanceDeskPayout[];
}

export interface PrismPaymentDetails {
  revision: number;
  methods: PaymentMethod[];
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface PrismPaymentQrImage {
  id: string;
  contentType: string;
  byteSize: number;
}

export type PrismPaymentHistoryKind =
  | "scheduled"
  | "reminded"
  | "reported"
  | "recorded"
  | "verified"
  | "not_accepted"
  | "applied"
  | "undone"
  | "disputed"
  | "dispute_closed"
  | "paid_in_full";

export interface PrismPaymentHistoryEntry {
  id: string;
  kind: PrismPaymentHistoryKind;
  at: string;
  title: string;
  detail: string;
  by: string | null;
  amount: number | null;
  receiptId?: string;
}

export interface PrismPaymentHistory {
  milestoneId: string;
  label: string;
  amount: number;
  paid: number;
  remaining: number;
  dueDate: string;
  entries: PrismPaymentHistoryEntry[];
}

export interface PrismPaymentReminder {
  milestoneId: string;
  remindedOn: string;
  alreadySentToday: boolean;
}
