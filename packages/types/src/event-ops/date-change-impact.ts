import type { PrismPlanApplyResult, PrismPlanPreview } from "./planning.js";

export interface PrismDateChangeSupplier {
  requestId: string;
  supplierId: string | null;
  supplierName: string;
  category: string;
  assignmentStatus: string;
  conflicts: string[];
}

export type PrismDateChangePaymentState = "paid" | "partial" | "open";

export interface PrismDateChangePayment {
  milestoneId: string;
  label: string;
  amount: number;
  amountPaid: number;
  remaining: number;
  dueDate: string;
  state: PrismDateChangePaymentState;
  suggestedDueDate: string | null;
}

export type PrismDateChangeApprovedKind = "conforme" | "proposal" | "floorplan" | "billing";

export interface PrismDateChangeApprovedWork {
  kind: PrismDateChangeApprovedKind;
  label: string;
  detail: string;
}

export interface PrismDateChangePlan {
  templates: PrismPlanPreview[];
  movable: number;
  kept: number;
}

export interface PrismDateChangeImpact {
  eventId: string;
  eventName: string;
  currentDate: string;
  newDate: string | null;
  shiftDays: number | null;
  planApplicable: boolean;
  plan: PrismDateChangePlan;
  suppliers: PrismDateChangeSupplier[];
  payments: PrismDateChangePayment[];
  approvedWork: PrismDateChangeApprovedWork[];
}

export type PrismDateChangePlanApplyResult = PrismPlanApplyResult;
