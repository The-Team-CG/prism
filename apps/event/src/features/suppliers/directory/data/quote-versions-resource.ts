import { defineResource } from "@prism/portal-query";
import { pmcmApi } from "@/lib/prism-api";

export const pmcmQuoteVersions = defineResource({
  name: "pmcm.quote-versions",
  fetch: async (key: string) => {
    const [eventId, quoteId] = key.split(":") as [string, string];
    return (await pmcmApi.quoteRevisions.versions({ params: { eventId, quoteId } })).versions;
  },
});
