import { parseContract, reviewRequirementFileSchema } from "@prism/types";
import { fileRequirementsMatrixRepository } from "../../matrix/data/file-requirements-matrix-repository";
import type { PmcmReviewEntry } from "../model/pmcm-file-library";

export function reviewRequirementFile(eventId: string, entry: Pick<PmcmReviewEntry, "key" | "documentId">, decision: "approve" | "reject", reason = "") {
  const input = parseContract(reviewRequirementFileSchema, { documentId: entry.documentId, decision, ...(decision === "reject" ? { reason } : {}) }, "Review");
  return fileRequirementsMatrixRepository.review(eventId, entry.key, input);
}

export async function approveRequirementFiles(eventId: string, entries: PmcmReviewEntry[]) {
  const failed: string[] = [];
  for (const entry of entries) {
    try {
      await reviewRequirementFile(eventId, entry, "approve");
    } catch {
      failed.push(entry.fileName);
    }
  }
  return failed;
}
