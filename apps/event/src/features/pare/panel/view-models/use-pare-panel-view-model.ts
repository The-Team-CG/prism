"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PAREApprovalRecord, PrismAiSuggestionDecision, SupplierWithdrawalInput } from "@prism/types";
import { createPareRepository } from "../data/pare-repository";
import { selectEventPareApprovals } from "../model/pare-panel-rules";
import { errorText } from "@prism/ui/error-text";

export function useParePanelViewModel({
  eventId,
  onWithdraw,
}: {
  eventId: string;
  onWithdraw: (requestId: string, input: SupplierWithdrawalInput) => Promise<void>;
}) {
  const repository = useMemo(() => createPareRepository(), []);
  const [approvals, setApprovals] = useState<PAREApprovalRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const eventApprovals = useMemo(
    () => selectEventPareApprovals(approvals, eventId),
    [approvals, eventId],
  );

  const fetchApprovals = useCallback(async () => {
    setLoading(true);
    try {
      setApprovals(await repository.listPending());
    } catch {
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    void fetchApprovals();
  }, [fetchApprovals]);

  const handleWithdraw = useCallback(async (requestId: string, input: SupplierWithdrawalInput) => {
    setWithdrawingId(requestId);
    setError(null);
    try {
      await onWithdraw(requestId, input);
      await new Promise((resolve) => setTimeout(resolve, 800));
      await fetchApprovals();
    } catch (err) {
      setError(errorText(err, "Withdraw failed"));
    } finally {
      setWithdrawingId(null);
    }
  }, [fetchApprovals, onWithdraw]);

  const decide = useCallback(async (id: string, run: () => Promise<PrismAiSuggestionDecision>, failure: string) => {
    setActionBusy(true);
    setError(null);
    try {
      const decision = await run();
      setApprovals((previous) => previous.map((approval) => (approval.id === id ? { ...approval, status: decision.status } : approval)));
      const failed = decision.runs.find((step) => step.status === "failed");
      if (failed) setError(`${failed.label}: ${failed.error ?? "this step could not run"}`);
    } catch (err) {
      setError(errorText(err, failure));
    } finally {
      setActionBusy(false);
    }
  }, []);

  const handleApprove = useCallback((id: string) => decide(id, () => repository.approve(id), "Approve failed"), [decide, repository]);
  const handleReject = useCallback((id: string) => decide(id, () => repository.decline(id), "Reject failed"), [decide, repository]);

  return {
    approvals,
    eventApprovals,
    loading,
    actionBusy,
    withdrawingId,
    error,
    status: loading || actionBusy || Boolean(withdrawingId) ? ("loading" as const) : error ? ("error" as const) : ("idle" as const),
    fetchApprovals,
    handleWithdraw,
    handleApprove,
    handleReject,
  };
}
