
export type FloorPlanDraftLike = {
  id: string;
  isActive?: boolean;
  status?: string;
  sourceType?: string;
  createdByRole?: string;
};

export function selectActiveDraft<T extends FloorPlanDraftLike>(
  drafts: T[] | undefined | null,
): T | undefined {
  if (!drafts?.length) return undefined;
  return drafts.find((d) => d.isActive) ?? drafts[0];
}

export function isOcularVisitCleared(status: string | null | undefined): boolean {
  return status === "completed" || status === "waived";
}

export function canSubmitFloorPlanDraft(status?: string): boolean {
  if (!status) return true;
  return status !== "in_review" && status !== "approved";
}

export function canApproveFloorPlanDraft(status?: string): boolean {
  if (!status) return true;
  return status !== "approved";
}

export function canViewClientPreference(
  draft: Pick<FloorPlanDraftLike, "status" | "sourceType" | "createdByRole">,
): boolean {
  if (draft.sourceType !== "client_preference") return false;
  if (draft.createdByRole === "client") {
    return draft.status === "client_submitted" || draft.status === "revision_requested";
  }
  return (draft.createdByRole === "pmcm-admin" || draft.createdByRole === "coordinator") &&
    draft.status === "approved";
}

export function canReopenClientPreference(
  draft: Pick<FloorPlanDraftLike, "status" | "sourceType" | "createdByRole">,
  eventFloorPlanStatus: string | null | undefined,
  drafts: Array<Pick<FloorPlanDraftLike, "isActive" | "status" | "sourceType">>,
): boolean {
  if (draft.sourceType !== "client_preference" || draft.createdByRole !== "client" || draft.status !== "client_submitted") return false;
  if (eventFloorPlanStatus === "approved") return false;
  return !drafts.some(
    (candidate) =>
      candidate.isActive &&
      candidate.status === "approved" &&
      candidate.sourceType !== "client_preference",
  );
}

export type FloorPlanDraftForWorkspace = FloorPlanDraftLike & {
  sourceType?: string;
  approvedAt?: string;
  approvedSnapshotAt?: string;
  reviewedAt?: string;
  updatedAt?: string;
  createdAt?: string;
};

export type FloorplanWorkspaceGroups<T> = {
  official: T | undefined;
  inProgress: T[];
  clientPreferences: T[];
  history: T[];
};

function approvalTime(draft: FloorPlanDraftForWorkspace): string {
  return draft.approvedSnapshotAt ?? draft.approvedAt ?? draft.reviewedAt ?? draft.updatedAt ?? draft.createdAt ?? "";
}

function recency(draft: FloorPlanDraftForWorkspace): string {
  return draft.updatedAt ?? draft.createdAt ?? "";
}

export function groupFloorplanDrafts<T extends FloorPlanDraftForWorkspace>(drafts: T[]): FloorplanWorkspaceGroups<T> {
  const clientPreferences = drafts
    .filter((draft) => draft.sourceType === "client_preference")
    .sort((a, b) => recency(b).localeCompare(recency(a)));
  const officialDrafts = drafts.filter((draft) => draft.sourceType !== "client_preference");
  const approved = officialDrafts
    .filter((draft) => draft.status === "approved")
    .sort((a, b) => approvalTime(b).localeCompare(approvalTime(a)));
  const official = approved.find((draft) => draft.isActive) ?? approved[0];
  return {
    official,
    inProgress: officialDrafts
      .filter((draft) => draft.status !== "approved")
      .sort((a, b) => recency(b).localeCompare(recency(a))),
    clientPreferences,
    history: approved.filter((draft) => draft !== official),
  };
}

export function floorplanDraftActions(
  draft: Pick<FloorPlanDraftLike, "status" | "sourceType" | "createdByRole">,
  eventFloorPlanStatus: string | null | undefined,
  drafts: Array<Pick<FloorPlanDraftLike, "isActive" | "status" | "sourceType">>,
) {
  const isClientPreference = draft.sourceType === "client_preference";
  return {
    canEdit: !isClientPreference,
    canSubmit: !isClientPreference && ["pmcm_draft", "revision_requested"].includes(draft.status ?? ""),
    canApprove: !isClientPreference && draft.status === "in_review",
    canViewPreference: canViewClientPreference(draft),
    canReopenPreference: canReopenClientPreference(draft, eventFloorPlanStatus, drafts),
  };
}
