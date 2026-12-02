"use client";

import { useResource } from "@prism/portal-query";
import { supplierQuoteVersions } from "../data/quote-versions-resource";

export function useQuoteVersions(requestId: string, open: boolean) {
  const state = useResource(supplierQuoteVersions, open ? requestId : null);
  return { versions: state.data ?? [], loading: open && !state.data && !state.error };
}
