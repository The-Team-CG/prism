"use client";

import { useEffect, useRef, useState } from "react";
import { clientFilesLastSeenStore } from "../data/client-files-last-seen-store";

export function useClientFilesLastSeen(actorId: string | undefined, eventId: string | null): string | null {
  const recorded = useRef(new Set<string>());
  const [previous, setPrevious] = useState<Record<string, string | null>>({});

  useEffect(() => {
    if (!actorId || !eventId) return;
    const visit = `${actorId}:${eventId}`;
    if (recorded.current.has(visit)) return;
    recorded.current.add(visit);
    const before = clientFilesLastSeenStore.get(actorId, eventId);
    clientFilesLastSeenStore.set(actorId, eventId, new Date().toISOString());
    setPrevious((current) => ({ ...current, [eventId]: before }));
  }, [actorId, eventId]);

  return eventId ? previous[eventId] ?? null : null;
}
