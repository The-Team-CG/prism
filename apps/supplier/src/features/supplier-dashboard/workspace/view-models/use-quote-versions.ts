"use client";

import { useResource } from "@prism/portal-query";
import { supplierQuoteVersions } from "../data/quote-versions-resource";

/** The versions of the supplier's quote on a request, loaded only when they open the history. */
export function useQuoteVersions(requestId: string, open: boolean) {
  const state = useResource(supplierQuoteVersions, open ? requestId : null);
  return { versions: state.data ?? [], loading: open && !state.data && !state.error };
}
