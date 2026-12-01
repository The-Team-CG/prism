"use client";

import { MessageCircle } from "lucide-react";
import { Button } from "@prism/ui/components/button";
import { useProposalConversation } from "../view-models/use-proposal-conversation";

/** UAT 4.7: questions about the proposal go to one conversation with PMCM in Messages. Asking never approves it or uses a change request. */
export function ProposalConversationCard({ eventId }: { eventId: string }) {
  const vm = useProposalConversation(eventId);
  return (
    <section aria-labelledby="proposal-conversation-heading" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-5">
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="proposal-conversation-heading" className="text-base font-semibold text-foreground">Questions about the proposal?</h2>
        <p className="text-sm text-muted-foreground">Message PMCM directly. Asking a question doesn&apos;t approve the proposal or use a change request.</p>
        {vm.error ? <p role="alert" className="mt-1 text-sm text-destructive">{vm.error}</p> : null}
      </div>
      <Button type="button" variant="outline" disabled={vm.opening} onClick={() => void vm.open()}>
        <MessageCircle className="size-4" /> {vm.opening ? "Opening…" : "Message PMCM"}
      </Button>
    </section>
  );
}
