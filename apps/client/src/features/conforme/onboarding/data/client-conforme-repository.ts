import { resolvePrismApiBaseUrl } from "@prism/api-client";
import type { ConformeClientSignatureInput, PrismConformeExecution } from "@prism/types";
import { clientRoutesApi } from "@/lib/prism-api";

export const clientConformeRepository = {
  /** The conformes waiting for this client's signature, or their signed one. */
  load(): Promise<{ executions: PrismConformeExecution[] }> {
    return clientRoutesApi.conforme.current();
  },

  /** Signs the exact version shown: its id, version and hash travel with the signature. */
  sign(execution: PrismConformeExecution, signature: ConformeClientSignatureInput): Promise<PrismConformeExecution> {
    return clientRoutesApi.conforme.sign({
      body: { ...signature, executionId: execution.id, templateVersion: execution.templateVersion, documentSha256: execution.documentSha256 },
    });
  },

  /** The conforme as PMCM's PDF; the session cookie authorises the download. */
  pdfUrl() {
    return `${resolvePrismApiBaseUrl()}/client/conforme-execution/pdf`;
  },
};
