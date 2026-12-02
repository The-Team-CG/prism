import { parseContract, submitOwnPrivacyRequestSchema, type PrismOwnPrivacyRequest } from "@prism/types";
import { clientPrivacyRequestRepository } from "../data/client-privacy-repository";

export function submitClientPrivacyRequest(draft: unknown): Promise<PrismOwnPrivacyRequest> {
  const input = parseContract(submitOwnPrivacyRequestSchema, draft, "Privacy request");
  return clientPrivacyRequestRepository.submit(input);
}
