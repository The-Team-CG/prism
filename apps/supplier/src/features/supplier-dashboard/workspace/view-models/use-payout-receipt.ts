"use client";

import { useState } from "react";
import { useInvalidate } from "@prism/portal-query";
import type { PrismSupplierPayoutRecord } from "@prism/types";
import { supplierWorkflowRepository } from "../data/supplier-workflow-repository";
import { supplierWorkspaceResource } from "../data/supplier-workspace-resource";
import { loadSupplierDashboardSession } from "../use-cases/supplier-workspace-actions";
import { errorText } from "@prism/ui/error-text";

export type PayoutReceiptTarget = { record: PrismSupplierPayoutRecord; eventId: string; label: string; alreadyConfirmed: boolean };

export function usePayoutReceipt(supplierId: string) {
  const invalidate = useInvalidate();
  const [target, setTarget] = useState<PayoutReceiptTarget | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function open(next: PayoutReceiptTarget) {
    setTarget(next);
    setFile(null);
    setError(null);
  }

  async function submit() {
    const session = loadSupplierDashboardSession();
    if (!target || !session) return;
    if (target.alreadyConfirmed && !file) return setError("Choose your official receipt to send.");
    setBusy(true);
    try {
      await supplierWorkflowRepository.confirmPayoutReceived(session, supplierId, target.eventId, target.record.id, file ?? undefined);
      setTarget(null);
      await invalidate(supplierWorkspaceResource);
    } catch (cause) {
      setError(errorText(cause, "Could not send this. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return { target, open, close: () => setTarget(null), file, setFile, error, busy, submit };
}

export type PayoutReceiptViewModel = ReturnType<typeof usePayoutReceipt>;
