import { defineResource } from "@prism/portal-query";
import { pmcmApi } from "@/lib/prism-api";

/** Every version of a supplier's quote, oldest first; keyed `eventId:quoteId`. */
export const pmcmQuoteVersions = defineResource({
  name: "pmcm.quote-versions",
  fetch: async (key: string) => {
    const [eventId, quoteId] = key.split(":") as [string, string];
    return (await pmcmApi.quoteRevisions.versions({ params: { eventId, quoteId } })).versions;
  },
});
