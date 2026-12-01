import { defineResource } from "@prism/portal-query";
import { resolvePrismApiBaseUrl } from "@prism/api-client";
import { supplierRoutesApi } from "@/lib/prism-api";

/** UAT PRO-4: the files PMCM attached to one of the supplier's quote requests. */
export const quoteRequestFiles = defineResource({
  name: "supplier.quote-request-files",
  fetch: async (requestId: string) => (await supplierRoutesApi.quoteRequests.files({ params: { requestId } })).files,
});

/** A file's download address. The browser sends the supplier's session cookie with it. */
export function quoteRequestFileUrl(requestId: string, fileId: string) {
  return `${resolvePrismApiBaseUrl()}/supplier/quote-requests/${encodeURIComponent(requestId)}/files/${encodeURIComponent(fileId)}`;
}
