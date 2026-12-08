"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { conversationHash } from "@prism/ui/portal-path";
import { dashboardHref } from "../../workspace/model/client-dashboard-navigation";
import { proposalConversationRepository } from "../data/proposal-conversation-repository";
import { errorText } from "@prism/ui/error-text";

export function useProposalConversation(eventId: string) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback(async () => {
    setOpening(true);
    setError(null);
    try {
      const { threadId } = await proposalConversationRepository.open(eventId);
      router.push(`${dashboardHref("messages", eventId)}${conversationHash(threadId)}`);
    } catch (cause) {
      setError(errorText(cause, "Could not open the conversation."));
      setOpening(false);
    }
  }, [eventId, router]);

  return { opening, error, open };
}
