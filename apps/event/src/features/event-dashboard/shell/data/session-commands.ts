import { createEventOpsClient } from "@prism/api-client";

const logoutClient = createEventOpsClient({ credentials: "include" });

export function logoutEventSession() {
  return logoutClient.auth.logout();
}
