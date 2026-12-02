import { resolvePrismApiBaseUrl } from "@prism/api-client";
import { defineResource } from "@prism/portal-query";
import type { ConformeClientSignatureInput, PrismConformeExecution } from "@prism/types";
import { clientRoutesApi } from "@/lib/prism-api";

export const clientEventConformeRepository = {
  async load(eventId: string): Promise<PrismConformeExecution | null> {
    return (await clientRoutesApi.conforme.forEvent({ params: { eventId } })).execution;
  },

  sign(execution: PrismConformeExecution, signature: ConformeClientSignatureInput): Promise<PrismConformeExecution> {
    return clientRoutesApi.conforme.sign({
      body: { ...signature, executionId: execution.id, templateVersion: execution.templateVersion, documentSha256: execution.documentSha256 },
    });
  },

  pdfUrl(eventId: string) {
    return `${resolvePrismApiBaseUrl()}/client/events/${encodeURIComponent(eventId)}/conforme-execution/pdf`;
  },
};

export const clientEventConformeResource = defineResource({
  name: "client.event-conforme",
  fetch: (eventId: string) => clientEventConformeRepository.load(eventId),
});
