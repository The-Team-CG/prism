import { defineResource } from "@prism/portal-query";
import { supplierRoutesApi } from "@/lib/prism-api";

export const supplierQuoteVersions = defineResource({
  name: "supplier.quote-versions",
  fetch: async (requestId: string) => (await supplierRoutesApi.quoteRequests.versions({ params: { requestId } })).versions,
});
