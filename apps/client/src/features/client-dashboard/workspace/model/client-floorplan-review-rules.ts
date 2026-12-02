import { formatPortalDate } from "@prism/ui/format-date";
import type { PrismFloorPlanDraft } from "@prism/types";
import { selectClientFloorPlanDraft } from "./client-dashboard-selectors";
import { draftIsOfficial } from "./client-dashboard-view-rules";

export function floorPlanRevisionComment(draft: PrismFloorPlanDraft | undefined) {
  return draft?.revisionComment?.trim() || null;
}

export function clientVisibleOfficialPlan(draft: PrismFloorPlanDraft | undefined): PrismFloorPlanDraft | undefined {
  return draft && ["approved", "in_review", "revision_requested"].includes(draft.status) ? draft : undefined;
}

export function selectClientFloorPlanLayout(officialDraft: PrismFloorPlanDraft | undefined, preferenceDrafts: PrismFloorPlanDraft[]) {
  const officialPlan = clientVisibleOfficialPlan(officialDraft && draftIsOfficial(officialDraft) ? officialDraft : undefined);
  const activeDraft = officialPlan ? preferenceDrafts[0] : selectClientFloorPlanDraft(officialDraft, preferenceDrafts);
  const isOfficial = activeDraft !== undefined && draftIsOfficial(activeDraft);
  const draftApproved = isOfficial && activeDraft?.status === "approved";
  return {
    officialPlan,
    activeDraft,
    isOfficial,
    draftApproved,
    approved: officialPlan?.status === "approved" || draftApproved,
    showReview: officialPlan?.status === "in_review",
    showPreferenceCard: !officialPlan || activeDraft !== undefined,
  };
}

export function officialPlanStatusLine(draft: PrismFloorPlanDraft): string {
  if (draft.status === "approved") return `Approved ${formatPortalDate(draft.approvedAt ?? draft.reviewedAt ?? draft.updatedAt)}`;
  if (draft.status === "revision_requested") return `You asked for changes ${formatPortalDate(draft.reviewedAt ?? draft.updatedAt)}. PMCM is revising it.`;
  return `Sent for your review ${formatPortalDate(draft.submittedAt ?? draft.updatedAt)}`;
}
