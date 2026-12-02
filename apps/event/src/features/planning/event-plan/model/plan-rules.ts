import type { PlanItemStatus, PrismEventPlanItem, PrismPlanChange, PrismPlanKeptReason, PrismPlanPreview } from "@prism/types";
import { formatPortalDate } from "@prism/ui/format-date";

export const PLAN_STATUS_LABELS: Record<PlanItemStatus, string> = { open: "Open", done: "Done", skipped: "Skipped" };

export interface PlanProgress {
  total: number;
  open: number;
  done: number;
  skipped: number;
  overdue: number;
}

export function planProgress(items: readonly PrismEventPlanItem[]): PlanProgress {
  const count = (status: PlanItemStatus) => items.filter((item) => item.status === status).length;
  return { total: items.length, open: count("open"), done: count("done"), skipped: count("skipped"), overdue: items.filter((item) => item.overdue).length };
}

export interface PlanGroup {
  templateId: string;
  templateName: string;
  items: PrismEventPlanItem[];
}

export function groupByTemplate(items: readonly PrismEventPlanItem[]): PlanGroup[] {
  const groups = new Map<string, PlanGroup>();
  for (const item of items) {
    const group = groups.get(item.templateId) ?? { templateId: item.templateId, templateName: item.templateName, items: [] };
    group.items.push(item);
    groups.set(item.templateId, group);
  }
  return [...groups.values()].sort((left, right) => left.templateName.localeCompare(right.templateName));
}

const FIELD_LABELS: Record<PrismPlanChange["field"], string> = {
  title: "Title",
  ownerRole: "Owner",
  dueDate: "Due",
  notes: "Notes",
  dependsOn: "Waits for",
};

export function changeLabel(change: PrismPlanChange): string {
  const show = (value: string) => (value === "" ? "nothing" : change.field === "dueDate" ? formatPortalDate(value) : value);
  return `${FIELD_LABELS[change.field]}: ${show(change.from)} → ${show(change.to)}`;
}

export const KEPT_REASON_LABELS: Record<PrismPlanKeptReason, string> = {
  done: "Already done, so it stays as it is",
  skipped: "Skipped, so it stays as it is",
  edited: "Edited by your team, so it stays as it is",
};

export function previewIsEmpty(preview: PrismPlanPreview): boolean {
  return preview.add.length === 0 && preview.update.length === 0;
}

const plural = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;

export function previewSummary(preview: PrismPlanPreview): string[] {
  return [
    preview.add.length > 0 ? `${plural(preview.add.length, "task", "tasks")} to add` : "",
    preview.update.length > 0 ? `${plural(preview.update.length, "task", "tasks")} to update` : "",
    preview.kept.length > 0 ? `${plural(preview.kept.length, "task", "tasks")} kept as they are` : "",
    preview.removedFromTemplate.length > 0 ? `${plural(preview.removedFromTemplate.length, "task", "tasks")} no longer in the template, left on the plan` : "",
    preview.unchanged > 0 ? `${plural(preview.unchanged, "task", "tasks")} already match` : "",
  ].filter(Boolean);
}

export function toggledStatus(item: Pick<PrismEventPlanItem, "status">): PlanItemStatus {
  return item.status === "open" ? "done" : "open";
}

export function ownerLabel(item: Pick<PrismEventPlanItem, "ownerName" | "ownerRole">): string {
  return item.ownerName ? `${item.ownerName} (${item.ownerRole})` : item.ownerRole;
}
