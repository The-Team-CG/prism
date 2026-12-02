import type { PrismSavedApproval } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export const approvalRepository = {
  /** The title, phone and signature this PMCM user last signed a conforme or addendum with. */
  async mine(): Promise<PrismSavedApproval | null> {
    return (await pmcmApi.conforme.myApproval()).approval;
  },
};
