"use client";

import { useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { savePrivacyDownload, type PrivacyRequestChoice } from "@prism/ui/privacy-requests";
import { supplierOwnPrivacyRequestsResource, supplierPrivacyNoticeResource, supplierPrivacyRequestRepository } from "../data/supplier-privacy-repository";
import { submitSupplierPrivacyRequest } from "../use-cases/submit-supplier-privacy-request";
import { errorText } from "@prism/ui/error-text";

const messageOf = (cause: unknown, fallback: string) => (errorText(cause, fallback));

export function useSupplierPrivacyRequestsViewModel() {
  const list = useResource(supplierOwnPrivacyRequestsResource, undefined);
  const notice = useResource(supplierPrivacyNoticeResource, undefined);
  const invalidate = useInvalidate();
  const [requestType, setRequestType] = useState<PrivacyRequestChoice>("access");
  const [details, setDetails] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  async function submit(): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      if (requestType === "export") savePrivacyDownload((await supplierPrivacyRequestRepository.download(password)).export);
      else await submitSupplierPrivacyRequest({ requestType, details, password });
      setDetails("");
      setPassword("");
      await invalidate(supplierOwnPrivacyRequestsResource);
      return true;
    } catch (cause: unknown) {
      setError(messageOf(cause, "The privacy request could not be submitted."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function cancel(requestId: string) {
    setCancellingId(requestId);
    setCancelError(null);
    try {
      await supplierPrivacyRequestRepository.cancel(requestId);
      await invalidate(supplierOwnPrivacyRequestsResource);
    } catch (cause: unknown) {
      setCancelError(messageOf(cause, "The request could not be cancelled."));
    } finally {
      setCancellingId(null);
    }
  }

  return {
    requests: list.status === "error" ? [] : list.data ?? [],
    status: list.status === "pending" ? ("loading" as const) : list.status,
    loadError: list.status === "error" ? errorText(list.error, "Unable to load your privacy requests.") : null,
    notice: notice.status === "ready" ? notice.data : null,
    requestType,
    details,
    password,
    busy,
    error,
    setRequestType,
    setDetails,
    setPassword,
    submit,
    cancellingId,
    cancelError,
    cancel,
  };
}

export type SupplierPrivacyRequestsViewModel = ReturnType<typeof useSupplierPrivacyRequestsViewModel>;
