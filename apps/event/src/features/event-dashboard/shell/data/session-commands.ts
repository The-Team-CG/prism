import { createEventOpsClient } from "@prism/api-client";
import { storedEventAccessToken } from "@/lib/prism-api";

const logoutClient = createEventOpsClient({ getAuthToken: storedEventAccessToken });

export function logoutEventSession() {
  return logoutClient.auth.logout();
}
