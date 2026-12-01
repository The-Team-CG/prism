import { defineResource } from "@prism/portal-query";
import { supplierRoutesApi } from "@/lib/prism-api";

/** Every version of the supplier's own quote on a request, oldest first. */
export const supplierQuoteVersions = defineResource({
  name: "supplier.quote-versions",
  fetch: async (requestId: string) => (await supplierRoutesApi.quoteRequests.versions({ params: { requestId } })).versions,
});
