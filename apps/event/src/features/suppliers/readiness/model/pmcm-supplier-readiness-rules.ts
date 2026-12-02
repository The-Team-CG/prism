import type {
  PrismPmcmSupplierReadinessItem,
  PrismSupplierQuoteRequest,
  PrismSupplierReadinessConcernKind,
  PrismSupplierReadinessSetupStatus,
} from "@prism/types";

export function categoriesWithSupplierGap(items: Array<Pick<PrismPmcmSupplierReadinessItem, "category" | "quoteLocked">>) {
  const lockedByCategory = new Map<string, boolean>();
  for (const item of items) {
    lockedByCategory.set(item.category, (lockedByCategory.get(item.category) ?? false) || item.quoteLocked);
  }
  return [...lockedByCategory.entries()].filter(([, locked]) => !locked).map(([category]) => category);
}

export function assignedSupplierRequests<T extends { status: string }>(requests: T[]): T[] {
  return requests.filter((request) => request.status === "selected");
}

export function supplierGapHardBlockCopy(categories: string[]) {
  if (categories.length === 0) return null;
  return `Do not advance planning until a supplier is selected in: ${categories.join(", ")}.`;
}

export function supplierReadinessRefreshKey(
  requests: Array<Pick<PrismSupplierQuoteRequest, "id" | "status" | "assignmentStatus" | "readinessStatus" | "eventDayStatus">>,
) {
  return requests
    .map((request) => [request.id, request.status, request.assignmentStatus, request.readinessStatus, request.eventDayStatus].join(":"))
    .sort()
    .join("|");
}

type ScheduleWindow = { ingressAt: string; egressAt: string };
type ScheduledItem = { id: string; category: string; quoteStatus: string; schedule: ScheduleWindow | null };

export function isProductionCategory(category: string) {
  return category.trim().toLowerCase() === "production";
}

export function scheduleWindowsOverlap(
  left: { ingressAt: string; egressAt: string },
  right: { ingressAt: string; egressAt: string },
) {
  return Date.parse(left.ingressAt) < Date.parse(right.egressAt) && Date.parse(right.ingressAt) < Date.parse(left.egressAt);
}

export function scheduleConflictItemIds(items: Array<Pick<ScheduledItem, "id" | "quoteStatus" | "schedule">>) {
  const selected = items.filter((item): item is typeof item & { schedule: NonNullable<typeof item.schedule> } => item.quoteStatus === "selected" && item.schedule != null);
  const conflicting = new Set<string>();
  selected.forEach((left, index) => {
    for (const right of selected.slice(index + 1)) {
      if (!scheduleWindowsOverlap(left.schedule, right.schedule)) continue;
      conflicting.add(left.id);
      conflicting.add(right.id);
    }
  });
  return conflicting;
}

export function orderSupplierSchedule<T extends ScheduledItem>(items: T[]): T[] {
  const rank = (item: T) => [isProductionCategory(item.category) ? 0 : 1, item.schedule ? Date.parse(item.schedule.ingressAt) : Number.POSITIVE_INFINITY] as const;
  return items
    .map((item, index) => ({ item, index, rank: rank(item) }))
    .sort((left, right) => (left.rank[0] - right.rank[0]) || (left.rank[1] - right.rank[1]) || (left.index - right.index))
    .map(({ item }) => item);
}

const SETUP_LABELS: Record<PrismSupplierReadinessSetupStatus, string> = {
  not_started: "Setup not started",
  late: "Ingress late",
  arrived: "Arrived",
  ready: "Set up ready",
  complete: "Done and leaving",
};

export function setupStatusLabel(status: PrismSupplierReadinessSetupStatus) {
  return SETUP_LABELS[status];
}

const CONCERN_LABELS: Record<PrismSupplierReadinessConcernKind, string> = {
  schedule_change_request: "Schedule change requested",
  contract_correction: "Contract correction",
  event_day_note: "Onsite note",
};

export function concernLabel(kind: PrismSupplierReadinessConcernKind) {
  return CONCERN_LABELS[kind];
}
