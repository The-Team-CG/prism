"use client";

import { useResource } from "@prism/portal-query";
import { quoteRequestFiles } from "../data/quote-request-files-resource";

export function useQuoteRequestFiles(requestId: string) {
  return useResource(quoteRequestFiles, requestId).data ?? [];
}
