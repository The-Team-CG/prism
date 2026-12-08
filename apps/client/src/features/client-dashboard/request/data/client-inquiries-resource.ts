import type { PrismClientInquiry } from "@prism/types";
import { defineResource } from "@prism/portal-query";
import { clientRoutesApi } from "@/lib/prism-api";

export const clientOwnInquiriesResource = defineResource<void, PrismClientInquiry[]>({
  name: "client.own-inquiries",
  fetch: async () => (await clientRoutesApi.inquiries.mine()).inquiries,
});
