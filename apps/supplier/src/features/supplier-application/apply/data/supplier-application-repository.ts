import { prismApi } from "@/lib/prism-api";
import type { CreateSupplierApplicationInput, PrismPublicSupplierCategory, PrismSupplierApplication } from "@prism/types";

export const supplierApplicationRepository = {
  create(input: CreateSupplierApplicationInput): Promise<PrismSupplierApplication> {
    return prismApi.createSupplierApplication(input);
  },

  listCategories(): Promise<PrismPublicSupplierCategory[]> {
    return prismApi.listSupplierCategories();
  },
};
