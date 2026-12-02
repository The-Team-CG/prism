import { parseContract, setStorageObjectExpirySchema } from "@prism/types";
import { pmcmDocumentRepository } from "../data/pmcm-document-repository";

export function setFileExpiry(objectId: string, expiresAt: string | null) {
  const input = parseContract(setStorageObjectExpirySchema, { expiresAt }, "Valid until");
  return pmcmDocumentRepository.setExpiry(objectId, input.expiresAt);
}
