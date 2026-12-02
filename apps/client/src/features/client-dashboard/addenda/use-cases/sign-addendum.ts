import { parseContract, signAddendumSchema, type ConformeClientSignatureInput } from "@prism/types";
import { clientAddendaRepository } from "../data/client-addenda-repository";
import type { ClientAddendum } from "../model/client-addenda-rules";

/** Signs the exact version on screen; the server refuses any other displayed version. */
export async function signAddendumUseCase(eventId: string, addendum: ClientAddendum, signature: ConformeClientSignatureInput) {
  if (!addendum.awaitsClient || !addendum.documentSha256) throw new Error("This addendum is not waiting for your signature.");
  const body = parseContract(signAddendumSchema, { ...signature, versionNumber: addendum.versionNumber, documentSha256: addendum.documentSha256 }, "Addendum signature");
  if (addendum.kind === "post_event") await clientAddendaRepository.signPostEvent(eventId, addendum.id, body);
  else await clientAddendaRepository.signChange(eventId, addendum.id, body);
}
