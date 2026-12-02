import type { PrismClientFloorplanSnapshotType, PrismClientSharedFloorplanEntry, PrismPlanSheetDetails } from "@prism/types";
import { sheetDetailsFor } from "@/features/floorplan/sheet-details";

export function isClientFloorplanSnapshotType(
  value: string,
): value is PrismClientFloorplanSnapshotType {
  return value === "submitted" || value === "approved";
}

export function clientSharedFloorplanSnapshotHref(
  eventId: string,
  draftId: string,
  snapshotType: PrismClientFloorplanSnapshotType,
): string {
  return `/dashboard/shared-floorplans/${encodeURIComponent(eventId)}/${encodeURIComponent(draftId)}/${snapshotType}`;
}

export function sharedSnapshotSheetDetails(entry: PrismClientSharedFloorplanEntry, type: PrismClientFloorplanSnapshotType, venue?: string): PrismPlanSheetDetails {
  return sheetDetailsFor({ eventName: entry.eventName, eventDate: entry.eventDate }, { name: entry.draftName, status: type === "approved" ? "approved" : "in_review" }, venue);
}
