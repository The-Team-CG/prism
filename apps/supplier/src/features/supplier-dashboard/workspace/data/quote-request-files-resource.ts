import { defineResource } from "@prism/portal-query";
import { resolvePrismApiBaseUrl } from "@prism/api-client";
import { supplierRoutesApi } from "@/lib/prism-api";

export const quoteRequestFiles = defineResource({
  name: "supplier.quote-request-files",
  fetch: async (requestId: string) => (await supplierRoutesApi.quoteRequests.files({ params: { requestId } })).files,
});

export function quoteRequestFileUrl(requestId: string, fileId: string) {
  return `${resolvePrismApiBaseUrl()}/supplier/quote-requests/${encodeURIComponent(requestId)}/files/${encodeURIComponent(fileId)}`;
}
