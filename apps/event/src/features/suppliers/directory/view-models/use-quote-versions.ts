"use client";

import { useResource } from "@prism/portal-query";
import { pmcmQuoteVersions } from "../data/quote-versions-resource";

/** A bid's versions, loaded only when PMCM opens its history. */
export function useQuoteVersions(eventId: string, quoteId: string, open: boolean) {
  const state = useResource(pmcmQuoteVersions, open ? `${eventId}:${quoteId}` : null);
  return { versions: state.data ?? [], loading: open && !state.data && !state.error };
}
