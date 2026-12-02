import { parseContract, submitOwnPrivacyRequestSchema, type PrismOwnPrivacyRequest } from "@prism/types";
import { supplierPrivacyRequestRepository } from "../data/supplier-privacy-repository";

export function submitSupplierPrivacyRequest(draft: unknown): Promise<PrismOwnPrivacyRequest> {
  const input = parseContract(submitOwnPrivacyRequestSchema, draft, "Privacy request");
  return supplierPrivacyRequestRepository.submit(input);
}
