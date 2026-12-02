"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { useRouter } from "next/navigation";
import type { PrismAuthenticatedSession } from "@prism/types";
import { portalAppPath } from "@prism/ui/portal-path";
import {
  deriveWorkspace,
  initialForm,
  mapSupplierWorkspaceError,
  mergeQuoteForms,
  sectionMeta,
} from "../model/supplier-workspace-rules";
import type {
  PrismSupplierQuoteRequest,
  QuoteFormState,
  SupplierDashboardSection,
  SupplierWorkspaceStatus,
} from "../model/supplier-workspace-types";
import { supplierSectionHref } from "../model/supplier-workspace-types";
import type { SupplierWithdrawalForm } from "../model/supplier-workspace-rules";
import {
  confirmSupplierAssignment,
  withdrawSupplierBooking,
  confirmSupplierReadiness,
  acknowledgeSupplierSchedule,
  loadSupplierDashboardSession,
  requestSupplierScheduleChange,
  saveSupplierContract,
  submitSupplierCreativeTask,
  signOutSupplier,
  submitOrReviseQuote,
  updateSupplierEventStatus,
  updateSupplierCreativeProgress,
} from "../use-cases/supplier-workspace-actions";
import { supplierWorkflowRepository } from "../data/supplier-workflow-repository";
import { supplierWorkspaceResource } from "../data/supplier-workspace-resource";

/** Sign-in that brings the supplier back to this page, with the request or booking it had open. */
function signInHereHref() {
  const here = `${portalAppPath(window.location.pathname)}${window.location.search}${window.location.hash}`;
  return `/sign-in?next=${encodeURIComponent(here)}`;
}

export function useSupplierWorkspaceViewModel(section: SupplierDashboardSection) {
  const router = useRouter();
  const [session, setSession] = useState<PrismAuthenticatedSession | null>(null);
  const setSection = (next: SupplierDashboardSection) => router.push(supplierSectionHref(next));
  const [forms, setForms] = useState<Record<string, QuoteFormState>>({});
  const [readinessNotes, setReadinessNotes] = useState<Record<string, string>>({});
  const [statusNotes, setStatusNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const contractSubmissionKeys = useRef<Record<string, { fingerprint: string; key: string }>>({});

  useEffect(() => {
    const current = loadSupplierDashboardSession();
    if (!current) {
      router.replace(signInHereHref());
      return;
    }
    setSession(current);
  }, [router]);

  // One shared read for every section: switching sections reuses it; commands refresh it.
  const bundle = useResource(supplierWorkspaceResource, session);
  const workspace = bundle.data?.workspace ?? null;
  const readinessBoard = bundle.data?.readinessBoard ?? null;
  const workflowWorkspace = bundle.data?.workflows ?? null;
  const loadError = bundle.status === "error" ? mapSupplierWorkspaceError(bundle.error) : null;
  const invalidate = useInvalidate();

  useEffect(() => {
    if (workspace) setForms((existing) => mergeQuoteForms(existing, workspace));
  }, [workspace]);

  async function refresh() {
    setError(null);
    await invalidate(supplierWorkspaceResource);
  }

  const derived = useMemo(
    () => deriveWorkspace(workspace),
    [workspace],
  );

  function updateForm(requestId: string, patch: Partial<QuoteFormState>) {
    setForms((cur) => ({
      ...cur,
      [requestId]: { ...(cur[requestId] ?? initialForm()), ...patch },
    }));
  }

  async function submitQuote(
    ev: FormEvent<HTMLFormElement>,
    req: PrismSupplierQuoteRequest,
  ) {
    ev.preventDefault();
    const form = forms[req.id] ?? initialForm();
    const existingQuote = derived.quoteByRequest.get(req.id);
    setBusy(req.id);
    setError(null);
    setNotice(null);
    try {
      const result = await submitOrReviseQuote({
        request: req,
        form,
        existingQuote,
      });
      setNotice(result.notice);
      await refresh();
    } catch (err) {
      setError(mapSupplierWorkspaceError(err, "Unable to submit quote"));
    } finally {
      setBusy(null);
    }
  }

  async function runAction(
    req: PrismSupplierQuoteRequest,
    action: string,
    task: () => Promise<{ notice: string }>,
  ) {
    setBusy(`${req.id}:${action}`);
    setError(null);
    setNotice(null);
    try {
      const result = await task();
      setNotice(result.notice);
      await refresh();
    } catch (err) {
      setError(mapSupplierWorkspaceError(err, "Action failed"));
    } finally {
      setBusy(null);
    }
  }

  async function signOut() {
    await signOutSupplier();
    router.replace("/sign-in");
  }

  const meta =
    session != null ? sectionMeta(section, session, workspace) : null;
  const shownError = error ?? loadError;
  const status: SupplierWorkspaceStatus = shownError ? "error" : workspace ? "success" : session ? "loading" : "idle";

  return {
    session,
    workspace,
    workflowWorkspace,
    readinessBoard,
    section,
    setSection,
    forms,
    readinessNotes,
    statusNotes,
    error: shownError,
    notice,
    busy,
    status,
    derived,
    meta,
    updateForm,
    submitQuote,
    setReadinessNote: (id: string, v: string) =>
      setReadinessNotes((c) => ({ ...c, [id]: v })),
    setStatusNote: (id: string, v: string) =>
      setStatusNotes((c) => ({ ...c, [id]: v })),
    confirmAssignment: (req: PrismSupplierQuoteRequest) =>
      runAction(req, "assignment", () =>
        confirmSupplierAssignment(session!, req),
      ),
    withdraw: (req: PrismSupplierQuoteRequest, form: SupplierWithdrawalForm) =>
      runAction(req, "withdraw", () => withdrawSupplierBooking(session!, req, form)),
    confirmReadiness: (req: PrismSupplierQuoteRequest) =>
      runAction(req, "readiness", () =>
        confirmSupplierReadiness(
          session!,
          req,
          readinessNotes[req.id] ?? req.readinessNotes ?? "",
        ),
      ),
    saveContract: (req: PrismSupplierQuoteRequest, file: File, contractTotal: number) =>
      runAction(req, "contract", () =>
        saveSupplierContract(
          session!,
          workspace!.supplier,
          req,
          file,
          contractTotal,
        ),
      ),
    acknowledgeSchedule: (requestId: string, revision: number) =>
      runWorkflowAction(`schedule:${requestId}`, () => acknowledgeSupplierSchedule(session!, requestId, revision)),
    requestScheduleChange: (requestId: string, revision: number, reason: string) =>
      runWorkflowAction(`schedule:${requestId}`, () => requestSupplierScheduleChange(session!, requestId, revision, reason)),
    updateCreativeProgress: (taskId: string, note: string) =>
      runWorkflowAction(`creative:${taskId}`, () => updateSupplierCreativeProgress(session!, taskId, note)),
    submitCreativeTask: (requestId: string, taskId: string, note: string, file?: File) => {
      const request = workspace?.quoteRequests.find((item) => item.id === requestId);
      if (!request || !workspace || !session) return;
      return runWorkflowAction(`creative:${taskId}`, () => submitSupplierCreativeTask(session, workspace.supplier, request, taskId, note, file));
    },
    downloadObject: async (objectId: string) => {
      if (!session) return;
      try {
        const download = await supplierWorkflowRepository.download(session, objectId);
        const url = URL.createObjectURL(download.blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = download.fileName;
        link.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        setError(mapSupplierWorkspaceError(err, "Unable to download file"));
      }
    },
    updateStatus: (req: PrismSupplierQuoteRequest, status: string, photo?: File) => {
      if (!workspace || !session) return;
      return runAction(req, status, () =>
        updateSupplierEventStatus(
          session,
          workspace.supplier,
          req,
          status,
          statusNotes[req.id] ?? req.eventDayNotes ?? "",
          photo,
        ),
      );
    },
    refresh: () => refresh(),
    signOut,
    goToSignIn: () => router.replace(signInHereHref()),
  };

  async function runWorkflowAction(key: string, task: () => Promise<{ notice: string }>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const result = await task();
      setNotice(result.notice);
      await refresh();
    } catch (err) {
      setError(mapSupplierWorkspaceError(err, "Action failed"));
    } finally {
      setBusy(null);
    }
  }
}
