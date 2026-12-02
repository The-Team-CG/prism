import { createEventOpsClient } from "@prism/api-client";

const logoutClient = createEventOpsClient({});

export function logoutEventSession() {
  return logoutClient.auth.logout();
}
