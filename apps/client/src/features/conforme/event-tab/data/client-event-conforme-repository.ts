import { resolvePrismApiBaseUrl } from "@prism/api-client";
import { defineResource } from "@prism/portal-query";
import type { ConformeClientSignatureInput, PrismConformeExecution } from "@prism/types";
import { clientRoutesApi } from "@/lib/prism-api";

export const clientEventConformeRepository = {
  /** The event's conforme: the newest version PMCM sent, waiting for the client or signed; null before PMCM sends one. */
  async load(eventId: string): Promise<PrismConformeExecution | null> {
    return (await clientRoutesApi.conforme.forEvent({ params: { eventId } })).execution;
  },

  /** Signs the exact version shown: its id, version and hash travel with the signature. */
  sign(execution: PrismConformeExecution, signature: ConformeClientSignatureInput): Promise<PrismConformeExecution> {
    return clientRoutesApi.conforme.sign({
      body: { ...signature, executionId: execution.id, templateVersion: execution.templateVersion, documentSha256: execution.documentSha256 },
    });
  },

  /** The event's conforme as PMCM's PDF; the session cookie authorises the download. */
  pdfUrl(eventId: string) {
    return `${resolvePrismApiBaseUrl()}/client/events/${encodeURIComponent(eventId)}/conforme-execution/pdf`;
  },
};

export const clientEventConformeResource = defineResource({
  name: "client.event-conforme",
  fetch: (eventId: string) => clientEventConformeRepository.load(eventId),
});
