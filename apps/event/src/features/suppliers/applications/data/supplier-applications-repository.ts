import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";
import type { PrismSupplierApplication, PrismSupplierCategory, ReviewSupplierApplicationInput } from "@prism/types";

export const supplierApplicationsRepository = {
  listCategories(): Promise<PrismSupplierCategory[]> {
    return eventApi.commercial.supplierCategories();
  },
  listInbox(): Promise<PrismSupplierApplication[]> {
    return eventApi.supplierApplications.listInbox();
  },
  review(applicationId: string, input: ReviewSupplierApplicationInput): Promise<PrismSupplierApplication> {
    return eventApi.supplierApplications.review(applicationId, input);
  },
};

export const supplierApplicationsInbox = defineResource({
  name: "pmcm.supplier-applications",
  staleMs: 60_000,
  fetch: (_actor: "signed-in") => eventApi.supplierApplications.listInbox(),
});
