"use client";

import { useCallback, useEffect, useState } from "react";
import type { PrismSupplierApplication, PrismSupplierCategory, ReviewSupplierApplicationInput } from "@prism/types";
import { supplierApplicationsRepository } from "../data/supplier-applications-repository";
import { errorText } from "@prism/ui/error-text";

export function useSupplierApplicationsInboxViewModel() {
  const [items, setItems] = useState<PrismSupplierApplication[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [categories, setCategories] = useState<PrismSupplierCategory[]>([]);
  const [approvalCategories, setApprovalCategories] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setItems(await supplierApplicationsRepository.listInbox());
    } catch (caught) {
      setError(errorText(caught, "Could not load applications."));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
    supplierApplicationsRepository.listCategories().then(setCategories, () => setCategories([]));
  }, [load]);

  function chooseApprovalCategory(applicationId: string, categoryId: string) {
    setApprovalCategories((current) => ({ ...current, [applicationId]: categoryId }));
  }

  async function review(applicationId: string, action: ReviewSupplierApplicationInput["action"]) {
    setBusy(true);
    setError(null);
    try {
      const chosenCategory = approvalCategories[applicationId];
      const input: ReviewSupplierApplicationInput =
        action === "decline" ? { action, declineReason } : action === "approve" && chosenCategory ? { action, categoryId: chosenCategory } : { action };
      await supplierApplicationsRepository.review(applicationId, input);
      setDecliningId(null);
      setDeclineReason("");
      await load();
    } catch (caught) {
      setError(errorText(caught, "Could not update application."));
      setBusy(false);
    }
  }

  function startDecline(applicationId: string) {
    setError(null);
    setDecliningId(applicationId);
    setDeclineReason("");
  }

  function cancelDecline() {
    setDecliningId(null);
    setDeclineReason("");
  }

  return {
    items, busy, error, decliningId, declineReason, setDeclineReason, review, startDecline, cancelDecline,
    categories, approvalCategories, chooseApprovalCategory,
  };
}
