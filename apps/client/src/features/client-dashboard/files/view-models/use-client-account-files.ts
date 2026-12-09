"use client";

import { useEffect, useMemo, useState } from "react";
import { useResource } from "@prism/portal-query";
import type { PrismEvent } from "@prism/types";
import { clientStoredFileSearch } from "../data/client-file-library-resources";
import { clientAccountFiles } from "../model/client-file-library";
import { errorText } from "@prism/ui/error-text";

const SEARCH_DELAY_MS = 250;

function useSettledValue<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

export function useClientAccountFiles(query: string | null, events: PrismEvent[]) {
  const settled = useSettledValue(query === null ? null : query.trim(), SEARCH_DELAY_MS);
  const resource = useResource(clientStoredFileSearch, settled);
  const files = useMemo(() => clientAccountFiles(resource.data ?? [], new Map(events.map((event) => [event.id, event.eventName]))), [resource.data, events]);
  const waiting = query !== null && (settled !== (query?.trim() ?? null) || resource.status === "pending");
  return { files, loading: waiting, error: resource.error ? errorText(resource.error, "Couldn't load your files. Try again.") : null };
}
