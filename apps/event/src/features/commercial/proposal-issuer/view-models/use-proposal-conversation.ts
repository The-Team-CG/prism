"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { conversationHash } from "@prism/ui/portal-path";
import { eventWorkspaceHref } from "@/features/event-dashboard/shell/model/event-dashboard-routing";
import { proposalIssuerRepository } from "../data/proposal-issuer-repository";

/** Opens the event's proposal conversation with the client in the event's Messages. */
export function useProposalConversation(eventId: string) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback(async () => {
    setOpening(true);
    setError(null);
    try {
      const { threadId } = await proposalIssuerRepository.openConversation(eventId);
      router.push(`${eventWorkspaceHref(eventId, "messages")}${conversationHash(threadId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the conversation.");
      setOpening(false);
    }
  }, [eventId, router]);

  return { opening, error, open };
}
