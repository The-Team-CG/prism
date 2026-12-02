import { clearPrismSession, PRISM_SESSION_STORAGE_KEYS } from "@prism/types";
import { clientApi } from "@/lib/prism-api";

export const confirmClientEmailChange = (token: string) => clientApi.auth.confirmEmailChange(token);

export const forgetClientSession = () => clearPrismSession(PRISM_SESSION_STORAGE_KEYS.client);
