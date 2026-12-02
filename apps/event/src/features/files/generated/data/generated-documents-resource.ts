import { PrismApiError, resolvePrismApiBaseUrl } from "@prism/api-client";
import { defineResource } from "@prism/portal-query";
import { eventApi, pmcmApi } from "@/lib/prism-api";
import type { GeneratedDocumentLinks, GeneratedDocumentSources } from "../model/generated-documents";

/** A part the signed-in actor may not read (a coordinator and the conforme), or that does not exist yet, lists nothing. */
async function orNothing<T>(read: Promise<T>, nothing: T): Promise<T> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof PrismApiError && (error.status === 403 || error.status === 404)) return nothing;
    throw error;
  }
}

/** What P.R.I.S.M. drew up for one event: the latest conforme and every change and post-event addendum. */
export const pmcmGeneratedDocuments = defineResource({
  name: "files.generated-documents",
  fetch: async ({ eventId, inquiryId }: { eventId: string; inquiryId: string }): Promise<GeneratedDocumentSources> => {
    const [conforme, addenda, postEventAddenda] = await Promise.all([
      orNothing(pmcmApi.conforme.latest({ params: { inquiryId } }), null),
      orNothing(eventApi.events.addenda(eventId), []),
      orNothing(pmcmApi.postEventAddenda.list({ params: { eventId } }).then((list) => list.addenda), []),
    ]);
    return { conforme, addenda, postEventAddenda };
  },
});

/** Each PDF is built on request; the session cookie authorises the download. */
export function generatedDocumentLinks(eventId: string, inquiryId: string): GeneratedDocumentLinks {
  const api = resolvePrismApiBaseUrl();
  const event = `${api}/events/${encodeURIComponent(eventId)}`;
  return {
    conforme: () => `${api}/inquiries/${encodeURIComponent(inquiryId)}/conforme-executions/latest/pdf`,
    addendum: (addendumId) => `${event}/addenda/${encodeURIComponent(addendumId)}/conforme-execution/pdf`,
    postEventAddendum: (addendumId) => `${event}/post-event-addenda/${encodeURIComponent(addendumId)}/pdf`,
  };
}
