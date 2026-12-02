import { defineResource } from "@prism/portal-query";
import { getEventCoverImage } from "@prism/api-client";
import { storedClientAccessToken } from "@/lib/prism-api";

export const clientEventCover = defineResource({
  name: "client.event-cover",
  staleMs: 4 * 60_000,
  fetch: (key: string) => getEventCoverImage(key.slice(0, key.indexOf(":")), { authToken: storedClientAccessToken() }),
});
