"use client";

import { useEffect, useRef, useState } from "react";
import type { PrismIssuedProposalSummary, ProposalRevisionArea, ReviewEventProposalInput } from "@prism/types";
import { useClientWorkspace } from "../../workspace/shared";
import { proposalReviewRepository } from "../data/proposal-review-repository";
import {
  canApproveProposal,
  canRequestProposalRevision,
  latestIssuedProposal,
  retainProposalDecisionKey,
  proposalReviewHeadline,
  remainingProposalRevisions,
} from "../model/proposal-review-rules";

export type ProposalDecisionDialog = "approve" | "revise" | null;

type Decision = ReturnType<typeof retainProposalDecisionKey>;
type DecisionContext = { packageReady: boolean; isDecider: boolean; hasOptions: boolean; option: "A" | "B" | null };

/** The decider can approve (naming a package when there are two) or ask for changes while revisions remain. */
function decisionAllowed(action: ReviewEventProposalInput["action"], event: Parameters<typeof canApproveProposal>[0], context: DecisionContext): boolean {
  if (action === "request_revision") return canRequestProposalRevision(event, context.packageReady, context.isDecider);
  if (!canApproveProposal(event, context.packageReady, context.isDecider)) return false;
  return !context.hasOptions || context.option !== null;
}

/** A two-package approval carries the package the client chose. */
function chosenOption(action: ReviewEventProposalInput["action"], hasOptions: boolean, option: "A" | "B" | null) {
  return action === "approve" && hasOptions && option ? { option } : {};
}

function decisionInput(action: ReviewEventProposalInput["action"], decision: Decision): ReviewEventProposalInput {
  return {
    action,
    idempotencyKey: decision.key,
    ...(action === "request_revision" ? { revisionNote: decision.revisionNote, revisionAreas: decision.revisionAreas } : {}),
    ...(decision.option ? { option: decision.option } : {}),
  };
}

function decisionNotice(action: ReviewEventProposalInput["action"], option: Decision["option"]): string {
  if (action !== "approve") return "Your change request is with PMCM. They'll send a new version for you to review.";
  return `You approved the proposal${option ? ` with Option ${option}` : ""}. PMCM will send you the conforme to sign.`;
}

function decisionError(caught: unknown): string {
  return caught instanceof Error ? caught.message : "Could not record your decision. Try again.";
}

export function useClientProposalTabViewModel() {
  const { selectedEvent, briefing, documents, refresh, setNotice, setError, setBusy, busy } = useClientWorkspace();
  const [revisionNote, setRevisionNote] = useState("");
  const [revisionAreas, setRevisionAreas] = useState<ProposalRevisionArea[]>([]);
  const [dialog, setDialog] = useState<ProposalDecisionDialog>(null);
  const [proposal, setProposal] = useState<PrismIssuedProposalSummary | null>(null);
  /** UAT 5.1: with Option A and B, the client chooses which one they approve; the conforme is built from it. */
  const [option, setOption] = useState<"A" | "B" | null>(null);
  const eventId = selectedEvent?.id;
  const issuedDocumentId = latestIssuedProposal(documents)?.id;
  // Reload when the event changes or PMCM issues a newer version (a new issued document appears).
  useEffect(() => {
    if (!eventId) return;
    let current = true;
    setProposal(null);
    proposalReviewRepository.latest(eventId).then(
      (result) => { if (current) setProposal(result.proposal); },
      (caught: unknown) => {
        if (current) {
          setProposal(null);
          setError(caught instanceof Error ? caught.message : "Could not load the issued proposal. Refresh the page to try again.");
        }
      },
    );
    return () => { current = false; };
  }, [eventId, issuedDocumentId, setError]);
  const pendingDecision = useRef<ReturnType<typeof retainProposalDecisionKey> | null>(null);
  const currentProposal = proposal?.eventId === eventId ? proposal : null;
  // The issued version the API returns is the proposal; its PDF in the file list is a copy and may arrive later.
  const packageReady = Boolean(currentProposal);
  const isDecider = currentProposal?.decider.isYou ?? false;
  const hasOptions = (currentProposal?.packages.length ?? 0) > 1;
  const event = selectedEvent;

  async function submit(action: ReviewEventProposalInput["action"]) {
    if (!event || !currentProposal || busy) return;
    if (!decisionAllowed(action, event, { packageReady, isDecider, hasOptions, option })) return;
    setBusy("proposal-review");
    setError(null);
    try {
      const decision = retainProposalDecisionKey(pendingDecision.current, {
        eventId: event.id, proposalId: currentProposal.id, action, revisionNote, revisionAreas,
        ...chosenOption(action, hasOptions, option),
      }, () => crypto.randomUUID());
      pendingDecision.current = decision;
      await proposalReviewRepository.review(event.id, decisionInput(action, decision));
      pendingDecision.current = null;
      setRevisionNote("");
      setRevisionAreas([]);
      setDialog(null);
      setNotice(decisionNotice(action, decision.option));
      await refresh();
    } catch (caught) {
      setError(decisionError(caught));
    } finally {
      setBusy(null);
    }
  }

  return {
    selectedEvent: event,
    proposal: currentProposal,
    packageReady,
    /** PMCM prices the package from the briefing, so a missing briefing is what holds the proposal up. */
    needsBriefing: !briefing,
    headline: event ? proposalReviewHeadline(event, packageReady) : "Proposal",
    isDecider,
    decider: currentProposal?.decider ?? null,
    revisionNote,
    setRevisionNote,
    revisionAreas,
    toggleRevisionArea: (area: ProposalRevisionArea, on: boolean) =>
      setRevisionAreas((current) => (on ? [...new Set([...current, area])] : current.filter((value) => value !== area))),
    dialog,
    setDialog,
    reviewing: busy === "proposal-review",
    canApprove: event ? canApproveProposal(event, packageReady, isDecider) : false,
    canRequestRevision: event ? canRequestProposalRevision(event, packageReady, isDecider) : false,
    remainingRevisions: event ? remainingProposalRevisions(event) : 0,
    hasOptions,
    option,
    setOption,
    canConfirmApproval: !hasOptions || option !== null,
    approve: () => submit("approve"),
    requestRevision: () => submit("request_revision"),
  };
}

export type ClientProposalTabViewModel = ReturnType<typeof useClientProposalTabViewModel>;
