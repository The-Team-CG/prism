import type {
  PrivacyRetentionAction,
  PrivacyRetentionAnchor,
  PrivacyRetentionCategory,
  PrivacyRetentionItemStatus,
} from "../schemas/privacy-retention-inputs.js";

export interface PrismRetentionPolicy {
  category: PrivacyRetentionCategory;
  label: string;
  description: string;
  periodDays: number;
  anchor: PrivacyRetentionAnchor;
  anchorLabel: string;
  action: PrivacyRetentionAction;
  enabled: boolean;
  sweepable: boolean;
  revision: number;
  updatedBy: string;
  updatedAt: string;
  history: PrismRetentionPolicyHistoryEntry[];
}

export interface PrismRetentionPolicyHistoryEntry {
  revision: number;
  changedBy: string;
  changedAt: string;
  reason: string;
  enabled: boolean;
  periodDays: number;
  action: PrivacyRetentionAction;
}

export interface PrismRetentionReviewItem {
  id: string;
  category: PrivacyRetentionCategory;
  subjectType: string;
  subjectId: string;
  eventId: string | null;
  subjectEmail: string;
  subjectName: string;
  anchorAt: string;
  dueSince: string;
  status: PrivacyRetentionItemStatus;
  decisionReason: string;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface PrismRetentionExecutionResult extends PrismRetentionReviewItem {
  touchedRecords: number;
  surfaces: string[];
}
