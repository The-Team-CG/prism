"use client";

import { useResource } from "@prism/portal-query";
import { quoteRequestFiles } from "../data/quote-request-files-resource";

/** UAT PRO-4: the files PMCM attached to a request, for its quote panel. */
export function useQuoteRequestFiles(requestId: string) {
  return useResource(quoteRequestFiles, requestId).data ?? [];
}
