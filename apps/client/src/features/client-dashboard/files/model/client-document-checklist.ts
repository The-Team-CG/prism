import type { PrismFileRequirementItem, PrismStoredObject } from "@prism/types";
import type { FileTally } from "@prism/ui/file-library";

export type ClientDocumentChecklistRow = {
  requirement: PrismFileRequirementItem;
  file?: PrismStoredObject;
  uploadable: boolean;
  needsClient: boolean;
};

export type ClientDocumentChecklist = {
  rows: ClientDocumentChecklistRow[];
  otherFiles: PrismStoredObject[];
};

const DONE: ReadonlySet<string> = new Set(["submitted", "generated", "approved", "complete"]);

export function isClientUploadableRequirement(item: PrismFileRequirementItem) {
  return item.origin === "custom" && item.ownerRole === "client";
}

export function buildClientDocumentChecklist(requirements: PrismFileRequirementItem[], files: PrismStoredObject[]): ClientDocumentChecklist {
  const byId = new Map(files.map((file) => [file.id, file]));
  const linked = new Set<string>();
  const rows = requirements.map((requirement) => {
    const file = requirement.uploadedObjectId ? byId.get(requirement.uploadedObjectId) : undefined;
    if (file) linked.add(file.id);
    const uploadable = isClientUploadableRequirement(requirement);
    const rejected = requirement.validationStatus === "rejected";
    return { requirement, file, uploadable, needsClient: uploadable && (rejected || !DONE.has(requirement.status)) };
  });
  rows.sort((left, right) => Number(right.needsClient) - Number(left.needsClient) || Number(left.requirement.overdue === false) - Number(right.requirement.overdue === false));
  return { rows, otherFiles: files.filter((file) => !linked.has(file.id)) };
}

export function clientRequirementReviewLabel(row: ClientDocumentChecklistRow): string {
  const { requirement } = row;
  if (requirement.validationStatus === "rejected") return "Not accepted. Upload a replacement";
  if (requirement.status === "approved" || requirement.status === "complete") return "Approved by PMCM";
  if (requirement.status === "submitted") return "Sent, waiting for PMCM review";
  if (requirement.status === "generated") return "Prepared by PMCM";
  if (requirement.status === "pending") return "In progress";
  return row.uploadable ? "Not uploaded yet" : "Not available yet";
}

export function clientFileTally(requirements: PrismFileRequirementItem[]): FileTally {
  const rows = buildClientDocumentChecklist(requirements, []).rows.filter((row) => row.uploadable);
  const open = rows.filter((row) => row.needsClient);
  return { total: rows.length, open: open.length, overdue: open.filter((row) => row.requirement.overdue).length };
}
