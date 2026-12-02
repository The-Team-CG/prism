import type { PrismSavedApproval } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export const approvalRepository = {
  async mine(): Promise<PrismSavedApproval | null> {
    return (await pmcmApi.conforme.myApproval()).approval;
  },
};
