"use client";

import { useEffect, useRef, useState } from "react";
import type { PrismLifecycleStage } from "@prism/types";
import { clientEventStageSeenStore } from "../data/client-event-stage-seen-store";
import { stageReachedMessage } from "../model/client-overview-glance";

export function useClientStageReached(actorId: string | undefined, eventId: string, stage: PrismLifecycleStage) {
  const recorded = useRef(new Set<string>());
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!actorId) return;
    const visit = `${actorId}:${eventId}:${stage}`;
    if (recorded.current.has(visit)) return;
    recorded.current.add(visit);
    const previous = clientEventStageSeenStore.get(actorId, eventId);
    if (previous !== stage) clientEventStageSeenStore.set(actorId, eventId, stage);
    setMessage(stageReachedMessage(previous, stage));
  }, [actorId, eventId, stage]);

  return { message, dismiss: () => setMessage(null) };
}
