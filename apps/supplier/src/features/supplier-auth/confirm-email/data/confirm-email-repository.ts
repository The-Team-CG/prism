import { clearPrismSession, PRISM_SESSION_STORAGE_KEYS } from "@prism/types";
import { supplierApi } from "@/lib/prism-api";

export const confirmSupplierEmailChange = (token: string) => supplierApi.auth.confirmEmailChange(token);

export const forgetSupplierSession = () => clearPrismSession(PRISM_SESSION_STORAGE_KEYS.supplier);
