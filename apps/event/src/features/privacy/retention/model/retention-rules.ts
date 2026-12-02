import type { PrismRetentionPolicy, PrismRetentionReviewItem } from "@prism/types";

export function canExecuteReviewItem(item: PrismRetentionReviewItem) {
  return item.status === "pending";
}

export function canDismissReviewItem(item: PrismRetentionReviewItem) {
  return item.status === "pending" || item.status === "held";
}

export function canEnablePolicy(policy: PrismRetentionPolicy) {
  return policy.sweepable;
}

export function parsePeriodDays(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const days = Number(trimmed);
  return days >= 30 && days <= 3650 ? days : null;
}

export function formatRetentionDays(days: number): string {
  if (days >= 365 && days % 365 === 0) return days === 365 ? "1 year" : `${days / 365} years`;
  return days === 1 ? "1 day" : `${days} days`;
}

export function retentionPeriodCopy(policy: Pick<PrismRetentionPolicy, "periodDays" | "anchorLabel">): string {
  return `${formatRetentionDays(policy.periodDays)} after ${policy.anchorLabel}`;
}

export function reviewStatusLabel(status: PrismRetentionReviewItem["status"]) {
  const labels: Record<PrismRetentionReviewItem["status"], string> = {
    pending: "Awaiting review",
    held: "Held by legal hold",
    executed: "Executed",
    dismissed: "Dismissed",
  };
  return labels[status];
}
