import type { PlanItemStatus, PlanningTemplateItemInput } from "../schemas/planning-inputs.js";

export type PrismPlanningTemplateItem = PlanningTemplateItemInput;

export interface PrismPlanningTemplateVersion {
  version: number;
  changeNote: string;
  publishedBy: string;
  publishedAt: string;
  items: PrismPlanningTemplateItem[];
}

export interface PrismPlanningTemplateSummary {
  id: string;
  name: string;
  description: string;
  currentVersion: number;
  itemCount: number;
  archived: boolean;
  updatedAt: string;
}

export interface PrismPlanningTemplate extends PrismPlanningTemplateSummary {
  versions: PrismPlanningTemplateVersion[];
}

export interface PrismEventPlanItem {
  id: string;
  eventId: string;
  templateId: string;
  templateName: string;
  templateVersion: number;
  key: string;
  title: string;
  ownerRole: string;
  ownerName: string;
  dueDate: string;
  status: PlanItemStatus;
  completedAt: string | null;
  completedBy: string | null;
  notes: string;
  dependsOn: string | null;
  dependsOnTitle: string | null;
  waiting: boolean;
  customized: boolean;
  overdue: boolean;
}

export type PrismPlanChangeField = "title" | "ownerRole" | "dueDate" | "notes" | "dependsOn";

export interface PrismPlanChange {
  field: PrismPlanChangeField;
  from: string;
  to: string;
}

export interface PrismPlanAddition {
  key: string;
  title: string;
  ownerRole: string;
  dueDate: string;
  pastDue: boolean;
}

export interface PrismPlanUpdate {
  id: string;
  key: string;
  title: string;
  changes: PrismPlanChange[];
}

export type PrismPlanKeptReason = "done" | "skipped" | "edited";

export interface PrismPlanKept {
  id: string;
  key: string;
  title: string;
  reason: PrismPlanKeptReason;
  changes: PrismPlanChange[];
}

export interface PrismPlanRemovedFromTemplate {
  id: string;
  key: string;
  title: string;
  status: PlanItemStatus;
}

export interface PrismPlanPreview {
  eventId: string;
  templateId: string;
  templateName: string;
  version: number;
  eventDate: string;
  previewToken: string;
  add: PrismPlanAddition[];
  update: PrismPlanUpdate[];
  kept: PrismPlanKept[];
  removedFromTemplate: PrismPlanRemovedFromTemplate[];
  unchanged: number;
}

export interface PrismPlanApplyResult {
  added: number;
  updated: number;
  kept: number;
  items: PrismEventPlanItem[];
}
