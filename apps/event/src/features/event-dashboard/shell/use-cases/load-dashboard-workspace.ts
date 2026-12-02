import type { PrismPmcmReference } from "@prism/types";
import { pmcmDashboardRepository } from "../data/pmcm-dashboard-repository";

export function loadPmcmReference(force = false): Promise<PrismPmcmReference> {
  return pmcmDashboardRepository.loadPmcmReference(force);
}

export function forgetPmcmReference() {
  pmcmDashboardRepository.forgetPmcmReference();
}

export function getCachedPmcmReference() {
  return pmcmDashboardRepository.getCachedPmcmReference();
}



export function isDashboardCacheFresh(loadedAt: number) {
  return pmcmDashboardRepository.isFresh(loadedAt);
}
