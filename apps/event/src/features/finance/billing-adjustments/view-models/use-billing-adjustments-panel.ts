"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type BillingDiscrepancySeverity,
  type ConformeApproverInput,
  type PrismAdditionalBilling,
  type PrismPostEventAddendum,
  PrismBillingCorrection,
  PrismBillingDispute,
  PrismBillingSource,
  PrismBillingStatement,
  PrismPaymentMilestone,
} from "@prism/types";
import { readStoredEventSession, type EventSession } from "@/app/lib/session";
import { billingAdjustmentRepository } from "../data/billing-adjustment-repository";
import { approvedBillingSources, isOwnBillingCorrectionRequest, openPostEventCharges, requiresSecondApprover } from "../model/billing-adjustment-rules";
import {
  submitAdditionalBilling,
  submitAdditionalBillingWaiver,
  submitBillingCorrection,
  submitBillingDispute,
  submitCorrectionResolution,
  submitDisputeResolution,
} from "../use-cases/submit-billing-adjustment";
import { toast } from "@prism/ui/components/sonner";

export function useBillingAdjustmentsPanel({
  eventId,
  statements,
  billingSources,
  payments,
}: {
  eventId: string;
  statements: PrismBillingStatement[];
  billingSources: PrismBillingSource[];
  payments: PrismPaymentMilestone[];
}) {
  const [disputes, setDisputes] = useState<PrismBillingDispute[]>([]);
  const [corrections, setCorrections] = useState<PrismBillingCorrection[]>([]);
  const [additionalBillings, setAdditionalBillings] = useState<PrismAdditionalBilling[]>([]);
  const [postEventAddenda, setPostEventAddenda] = useState<PrismPostEventAddendum[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<EventSession | null>(null);
  const currentEventId = useRef(eventId);
  currentEventId.current = eventId;

  useEffect(() => {
    setViewer(readStoredEventSession());
  }, []);

  const statement = statements.find((item) => item.eventId === eventId);
  const approvedSources = approvedBillingSources(billingSources.filter((source) => source.eventId === eventId));

  const [disputeDraft, setDisputeDraft] = useState<{ milestoneId: string; amount: string; reason: string; severity: BillingDiscrepancySeverity }>({ milestoneId: "", amount: "", reason: "", severity: "amount_discrepancy" });
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [correctionDraft, setCorrectionDraft] = useState<{ reason: string; correctedTotalAmount: string; severity: BillingDiscrepancySeverity }>({ reason: "", correctedTotalAmount: "", severity: "amount_discrepancy" });
  const [additionalDraft, setAdditionalDraft] = useState({ urgentIssueId: "", description: "", amount: "" });
  const [waiverReasons, setWaiverReasons] = useState<Record<string, string>>({});
  const [correctionNotes, setCorrectionNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const requestedEventId = eventId;
    try {
      const [workspace, addenda] = await Promise.all([
        billingAdjustmentRepository.loadBilling(),
        billingAdjustmentRepository.postEventAddenda(requestedEventId),
      ]);
      if (currentEventId.current !== requestedEventId) return;
      setPostEventAddenda(addenda);
      setDisputes((workspace.billingDisputes ?? []).filter((row) => row.eventId === requestedEventId));
      setCorrections((workspace.billingCorrections ?? []).filter((row) => row.eventId === requestedEventId));
      setAdditionalBillings((workspace.additionalBillings ?? []).filter((row) => row.eventId === requestedEventId));
      setError(null);
    } catch (cause) {
      if (currentEventId.current === requestedEventId) setError(cause instanceof Error ? cause.message : "Could not load billing adjustments.");
    }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  /** Runs one command, then reloads adjustments. Local rule and schema failures surface as the error message. */
  /** Runs one command, then reloads; true when it succeeded. */
  async function act(label: string, command: () => Promise<unknown>, onDone?: () => void): Promise<boolean> {
    const requestedEventId = eventId;
    setBusy(true);
    setError(null);
    try {
      await command();
      if (currentEventId.current !== requestedEventId) return false;
      onDone?.();
      toast.success(`${label} recorded.`);
      await load();
      return true;
    } catch (cause) {
      if (currentEventId.current === requestedEventId) setError(cause instanceof Error ? cause.message : `Could not record ${label.toLowerCase()}.`);
      return false;
    } finally {
      if (currentEventId.current === requestedEventId) setBusy(false);
    }
  }

  return {
    statement,
    payments: payments.filter((payment) => payment.eventId === eventId),
    approvedSources,
    disputes,
    corrections,
    additionalBillings,
    postEventAddenda,
    openCharges: openPostEventCharges(additionalBillings),
    postEventAddendumPdfUrl: (addendumId: string) => billingAdjustmentRepository.postEventAddendumPdfUrl(eventId, addendumId),
    sendPostEventAddendum: (approver: ConformeApproverInput) =>
      act("Post-event addendum", () => billingAdjustmentRepository.sendPostEventAddendum(eventId, approver)),
    busy,
    error,
    disputeDraft,
    setDisputeDraft,
    correctionDraft,
    setCorrectionDraft,
    additionalDraft,
    setAdditionalDraft,
    resolutionNotes,
    setResolutionNotes,
    waiverReasons,
    setWaiverReasons,
    correctionNotes,
    setCorrectionNotes,
    /** Amount discrepancies need a second PMCM approver; typo corrections do not. Rejection stays available to everyone. */
    canApproveCorrection: (correction: PrismBillingCorrection) =>
      viewer !== null && (!requiresSecondApprover(correction) || !isOwnBillingCorrectionRequest(correction, viewer)),
    isOwnCorrectionRequest: (correction: PrismBillingCorrection) =>
      viewer !== null && isOwnBillingCorrectionRequest(correction, viewer),
    resolveCorrection:(correctionId: string, action: "approve" | "reject") =>
      act(action === "approve" ? "Correction approval" : "Correction rejection", () => submitCorrectionResolution(billingAdjustmentRepository, eventId, correctionId, {
        action,
        resolutionNotes: correctionNotes[correctionId] ?? "",
      }), () => setCorrectionNotes((current) => ({ ...current, [correctionId]: "" }))),
    submitDispute: () => {
      if (!statement) { setError("Billing statement is required before recording a dispute."); return Promise.resolve(); }
      return act("Dispute", () => submitBillingDispute(billingAdjustmentRepository, eventId, {
        statementId: statement.id,
        milestoneId: disputeDraft.milestoneId || undefined,
        amount: Number(disputeDraft.amount),
        reason: disputeDraft.reason,
        severity: disputeDraft.severity,
        statementTotal: statement.totalAmount,
      }), () => setDisputeDraft({ milestoneId: "", amount: "", reason: "", severity: "amount_discrepancy" }));
    },
    resolveDispute: (disputeId: string, action: "resolve" | "reject") =>
      act("Dispute resolution", () => submitDisputeResolution(billingAdjustmentRepository, eventId, disputeId, {
        action,
        resolutionNotes: resolutionNotes[disputeId] ?? "",
      }), () => setResolutionNotes((current) => ({ ...current, [disputeId]: "" }))),
    submitCorrection: () => {
      if (!statement) { setError("Billing statement is required before requesting a correction."); return Promise.resolve(); }
      return act("Correction", () => submitBillingCorrection(billingAdjustmentRepository, eventId, {
        statementId: statement.id,
        reason: correctionDraft.reason,
        severity: correctionDraft.severity,
        // A typo correction never changes the amount, so the corrected-total field is not sent for it.
        correctedTotalAmount: correctionDraft.severity === "amount_discrepancy" && correctionDraft.correctedTotalAmount ? Number(correctionDraft.correctedTotalAmount) : undefined,
      }), () => setCorrectionDraft({ reason: "", correctedTotalAmount: "", severity: "amount_discrepancy" }));
    },
    submitAdditionalBilling: () =>
      act("Post-event charge", () => submitAdditionalBilling(billingAdjustmentRepository, eventId, {
        urgentIssueId: additionalDraft.urgentIssueId || undefined,
        description: additionalDraft.description,
        amount: Number(additionalDraft.amount.replace(/[^\d]/g, "")),
      }), () => setAdditionalDraft({ urgentIssueId: "", description: "", amount: "" })),
    waiveAdditionalBilling: (additionalBillingId: string) =>
      act("Waiver", () => submitAdditionalBillingWaiver(
        billingAdjustmentRepository,
        eventId,
        additionalBillingId,
        waiverReasons[additionalBillingId] ?? "",
      ), () => setWaiverReasons((current) => ({ ...current, [additionalBillingId]: "" }))),
  };
}
