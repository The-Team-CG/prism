import type { PrismFileRequirementItem } from "@prism/types";
import { createFileRequirementSchema, parseContract, updateFileRequirementSchema } from "@prism/types";
import { fileRequirementsMatrixRepository } from "../data/file-requirements-matrix-repository";
import {
  buildFileRequirementCreate,
  buildFileRequirementUpdate,
  type FileRequirementDraft,
} from "../model/file-requirements-matrix-rules";

export async function updateFileRequirement(eventId: string, item: PrismFileRequirementItem, draft: FileRequirementDraft) {
  const changes = buildFileRequirementUpdate(item, draft);
  if (!changes) return null;
  const input = parseContract(updateFileRequirementSchema, changes, "File requirement update");
  return fileRequirementsMatrixRepository.update(eventId, item.key, input);
}

export function createFileRequirement(eventId: string, draft: FileRequirementDraft) {
  const input = parseContract(createFileRequirementSchema, buildFileRequirementCreate(draft), "File requirement");
  return fileRequirementsMatrixRepository.create(eventId, input);
}

export function removeFileRequest(eventId: string, key: string) {
  return fileRequirementsMatrixRepository.remove(eventId, key);
}

export function remindAboutFileRequest(eventId: string, key: string) {
  return fileRequirementsMatrixRepository.remind(eventId, key);
}
