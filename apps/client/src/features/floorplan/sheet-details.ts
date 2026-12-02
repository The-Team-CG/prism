import type { PrismEvent, PrismFloorPlanDraft, PrismPlanSheetDetails } from "@prism/types";

export function sheetDetailsFor(
  event: Pick<PrismEvent, "eventName" | "eventDate" | "venue"> | null | undefined,
  draft: Pick<PrismFloorPlanDraft, "name" | "status" | "approvedAt">,
  venue?: string,
): PrismPlanSheetDetails {
  return {
    planName: draft.name,
    eventName: event?.eventName,
    eventDate: event?.eventDate,
    venue: event?.venue || venue || undefined,
    status: draft.status,
    approvedAt: draft.approvedAt,
  };
}
