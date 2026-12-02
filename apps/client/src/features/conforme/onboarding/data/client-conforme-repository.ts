import type { PrismConformeExecution } from "@prism/types";
import { clientRoutesApi } from "@/lib/prism-api";

export const clientConformeRepository = {
  /** The conformes waiting for this client's signature, or their signed one; each names its event. */
  load(): Promise<{ executions: PrismConformeExecution[] }> {
    return clientRoutesApi.conforme.current();
  },
};
