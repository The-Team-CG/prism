import type { PrismConformeExecution } from "@prism/types";
import { clientRoutesApi } from "@/lib/prism-api";

export const clientConformeRepository = {
  load(): Promise<{ executions: PrismConformeExecution[] }> {
    return clientRoutesApi.conforme.current();
  },
};
