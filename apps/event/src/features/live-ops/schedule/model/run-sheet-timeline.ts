import { formatPortalDate, formatPortalTime } from "@prism/ui/format-date";
import type { PrismRunSheetEntry, PrismRunSheetEntryKind } from "@prism/types";

export type RunSheetTimelineRow = PrismRunSheetEntry & {
  overdue: boolean;
  past: boolean;
};

export type RunSheetTimeline = {
  rows: RunSheetTimelineRow[];
  nowIndex: number;
};

export const RUN_SHEET_KIND_LABELS: Record<PrismRunSheetEntryKind, string> = {
  segment: "Program",
  ingress: "Supplier ingress",
  egress: "Supplier egress",
  task_due: "Task due",
  issue: "Open issue",
};

const NOT_STARTED = new Set(["planned", "open", "assigned", "pending"]);

export function buildRunSheetTimeline(entries: PrismRunSheetEntry[], now: Date): RunSheetTimeline {
  const nowMs = now.getTime();
  const rows = entries.map((entry) => {
    const startMs = Date.parse(entry.at);
    const past = startMs <= nowMs;
    const overdue = past && (
      entry.kind === "task_due"
      || ((entry.kind === "segment" || entry.kind === "ingress" || entry.kind === "egress") && NOT_STARTED.has(entry.status))
    );
    return { ...entry, past, overdue };
  });
  const firstUpcoming = rows.findIndex((row) => !row.past);
  return { rows, nowIndex: firstUpcoming === -1 ? rows.length : firstUpcoming };
}

export function formatRunSheetTime(iso: string) {
  return formatPortalTime(iso);
}

export function formatRunSheetDate(iso: string) {
  return formatPortalDate(iso);
}

export function eventRunSheetHref(eventId: string, dayId?: string) {
  const href = `/dashboard/events/${encodeURIComponent(eventId)}/run-sheet`;
  return dayId ? `${href}?dayId=${encodeURIComponent(dayId)}` : href;
}
