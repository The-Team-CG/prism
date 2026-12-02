import type { PrismUserRole } from "@prism/types";
import { isPmcmAdmin } from "@/app/lib/role-guards";

export function isLockedFloorplanDraft(status: string): boolean {
  return status === "in_review" || status === "approved";
}

export function opensReadOnly(input: { requested: boolean; storedStatus: string | null; screenStatus: string; archived: boolean; frozen: boolean }): boolean {
  return input.requested || isLockedFloorplanDraft(input.storedStatus ?? input.screenStatus) || input.archived || input.frozen;
}

export function isFloorplanEditorReadOnly(screenReadOnly: boolean, role: PrismUserRole): boolean {
  return screenReadOnly || !isPmcmAdmin(role);
}

const DRAFT_STATUS_LABELS: Readonly<Record<string, string>> = {
  client_submitted: "From the client",
  pmcm_draft: "Draft",
  in_review: "In review",
  revision_requested: "Revision requested",
  approved: "Approved",
};

export function draftStatusLabel(status: string): string | undefined {
  return DRAFT_STATUS_LABELS[status];
}
