"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type {
  PmcmSupplierHistoryQuery,
  PmcmSupplierProfileQuery,
  PmcmSupplierRecordsQuery,
  PrismPmcmSupplierCertificationsPage,
  PrismPmcmSupplierEngagement,
  PrismPmcmSupplierPage,
  PrismPmcmSupplierProfile,
  PrismPmcmSupplierRecordsPage,
  PrismPmcmSupplierReviewsPage,
  PrismSupplierCategory,
} from "@prism/types";
import type { EventSession } from "@/app/lib/session";
import { loadSupplierCategories } from "../use-cases/load-supplier-directory";
import {
  loadSupplierCertifications,
  loadSupplierDetail,
  loadSupplierEngagements,
  loadSupplierRecords,
  loadSupplierReviews,
} from "../use-cases/load-supplier-detail";
import { submitSupplierAction, type SupplierActionDraft } from "../use-cases/submit-supplier-action";
import type { SupplierActionResult } from "../use-cases/save-supplier-action";
import { FRESH_FOR_MS, actorKey, initialReadState, isAuthorizationError, privateRead, readError, type ReadState } from "./supplier-read-state";

const HISTORY_QUERY: PmcmSupplierHistoryQuery = { page: 0, pageSize: 25 };

/** One supplier's page: its profile, engagements, reviews, certifications and records, and PMCM's actions on it. */
export function useSupplierProfileViewModel({ supplierId, session }: { supplierId: string; session: EventSession | null }) {
  const ownerKey = actorKey(session);
  const canRead = session?.role === "pmcm-admin";
  const key = `${ownerKey}:${supplierId}`;
  const [categories, setCategories] = useState<PrismSupplierCategory[]>([]);
  const [profileState, setProfileState] = useState<ReadState<PrismPmcmSupplierProfile>>(initialReadState);
  const [engagementsState, setEngagementsState] = useState<ReadState<PrismPmcmSupplierPage<PrismPmcmSupplierEngagement>>>(initialReadState);
  const [reviewsState, setReviewsState] = useState<ReadState<PrismPmcmSupplierReviewsPage>>(initialReadState);
  const [certificationsState, setCertificationsState] = useState<ReadState<PrismPmcmSupplierCertificationsPage>>(initialReadState);
  const [recordsState, setRecordsState] = useState<ReadState<PrismPmcmSupplierRecordsPage>>(initialReadState);
  const [profilePeriod, setProfilePeriod] = useState<PmcmSupplierProfileQuery["period"]>("all");
  const [recordsPeriod, setRecordsPeriod] = useState<PmcmSupplierRecordsQuery["period"]>("30d");
  const [engagementPage, setEngagementPage] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [actionSaving, setActionSaving] = useState(false);
  const [actionResult, setActionResult] = useState<SupplierActionResult | null>(null);
  const lastRefreshAt = useRef(0);
  const activeRequestIds = useRef<Record<string, number>>({});

  const clearPrivateReads = useCallback(() => {
    for (const requestKey of ["profile", "engagements", "reviews", "certifications", "records"]) {
      activeRequestIds.current[requestKey] = (activeRequestIds.current[requestKey] ?? 0) + 1;
    }
    setProfileState(initialReadState());
    setEngagementsState(initialReadState());
    setReviewsState(initialReadState());
    setCertificationsState(initialReadState());
    setRecordsState(initialReadState());
  }, []);

  useEffect(() => {
    if (!canRead || !ownerKey) {
      setCategories([]);
      return;
    }
    const controller = new AbortController();
    loadSupplierCategories(controller.signal).then(setCategories).catch(() => undefined);
    return () => controller.abort();
  }, [canRead, ownerKey]);

  /** Starts one read for this supplier; a newer read of the same kind, or another actor, drops its answer. */
  const loadInto = useCallback(<T,>(requestKey: string, promise: Promise<T>, setter: Dispatch<SetStateAction<ReadState<T>>>, signal: AbortSignal) => {
    const requestId = (activeRequestIds.current[requestKey] ?? 0) + 1;
    activeRequestIds.current[requestKey] = requestId;
    setter((current) => ({ key, data: current.key === key ? current.data : null, loading: true, error: null }));
    return promise.then((data) => {
      if (signal.aborted || activeRequestIds.current[requestKey] !== requestId) return;
      setter({ key, data, loading: false, error: null });
    }).catch((error: unknown) => {
      if (signal.aborted || activeRequestIds.current[requestKey] !== requestId) return;
      if (isAuthorizationError(error)) {
        clearPrivateReads();
        return;
      }
      setter((current) => ({ key, data: current.key === key ? current.data : null, loading: false, error: readError(error) }));
      throw error;
    });
  }, [key, clearPrivateReads]);

  useEffect(() => {
    if (!canRead || !ownerKey) {
      clearPrivateReads();
      return;
    }
    const controller = new AbortController();
    loadInto("profile", loadSupplierDetail(supplierId, { period: profilePeriod }, controller.signal), setProfileState, controller.signal)
      .then(() => { lastRefreshAt.current = Date.now(); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [canRead, ownerKey, supplierId, profilePeriod, refreshVersion, loadInto, clearPrivateReads]);

  useEffect(() => {
    if (!canRead || !ownerKey) return;
    const controller = new AbortController();
    const settle = (promise: Promise<void>) => { promise.catch(() => undefined); };
    settle(loadInto("engagements", loadSupplierEngagements(supplierId, { ...HISTORY_QUERY, page: engagementPage }, controller.signal), setEngagementsState, controller.signal));
    settle(loadInto("reviews", loadSupplierReviews(supplierId, HISTORY_QUERY, controller.signal), setReviewsState, controller.signal));
    settle(loadInto("certifications", loadSupplierCertifications(supplierId, HISTORY_QUERY, controller.signal), setCertificationsState, controller.signal));
    settle(loadInto("records", loadSupplierRecords(supplierId, { ...HISTORY_QUERY, period: recordsPeriod }, controller.signal), setRecordsState, controller.signal));
    return () => controller.abort();
  }, [canRead, ownerKey, supplierId, engagementPage, recordsPeriod, refreshVersion, loadInto]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefreshAt.current >= FRESH_FOR_MS) setRefreshVersion((version) => version + 1);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  /** Reads everything again; rejects with the first failure so a saved action can say its refresh failed. */
  const refresh = useCallback(async () => {
    if (!canRead || !ownerKey) return;
    const controller = new AbortController();
    const results = await Promise.allSettled([
      loadInto("profile", loadSupplierDetail(supplierId, { period: profilePeriod }, controller.signal), setProfileState, controller.signal),
      loadInto("engagements", loadSupplierEngagements(supplierId, { ...HISTORY_QUERY, page: engagementPage }, controller.signal), setEngagementsState, controller.signal),
      loadInto("reviews", loadSupplierReviews(supplierId, HISTORY_QUERY, controller.signal), setReviewsState, controller.signal),
      loadInto("certifications", loadSupplierCertifications(supplierId, HISTORY_QUERY, controller.signal), setCertificationsState, controller.signal),
      loadInto("records", loadSupplierRecords(supplierId, { ...HISTORY_QUERY, period: recordsPeriod }, controller.signal), setRecordsState, controller.signal),
    ]);
    const failed = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failed) throw failed.reason;
    lastRefreshAt.current = Date.now();
    setActionResult((current) => current?.saved && current.refreshFailed ? { saved: true, refreshFailed: false } : current);
  }, [canRead, ownerKey, supplierId, profilePeriod, engagementPage, recordsPeriod, loadInto]);

  const currentProfile = privateRead(profileState, key);
  const currentEngagements = privateRead(engagementsState, key);
  const currentReviews = privateRead(reviewsState, key);
  const currentCertifications = privateRead(certificationsState, key);
  const currentRecords = privateRead(recordsState, key);

  const submitAction = useCallback(async (action: SupplierActionDraft) => {
    if (!canRead) return { saved: false, message: "PMCM access is required." } as const;
    setActionSaving(true);
    setActionResult(null);
    try {
      const visibleEngagements = currentEngagements.data?.items ?? [];
      const result = await submitSupplierAction(action, {
        refresh,
        eligibleReviewEventIds: visibleEngagements.filter((item) => item.canReview).map((item) => item.eventId),
        eligiblePromotionEventIds: visibleEngagements.filter((item) => item.canPromote).map((item) => item.eventId),
      });
      setActionResult(result);
      return result;
    } finally {
      setActionSaving(false);
    }
  }, [canRead, currentEngagements.data, refresh]);

  return {
    canRead,
    categories,
    profile: currentProfile.data,
    profileLoading: currentProfile.loading || (!currentProfile.data && !currentProfile.error && canRead),
    profileError: currentProfile.error,
    engagements: currentEngagements.data,
    engagementsLoading: currentEngagements.loading,
    engagementsError: currentEngagements.error,
    engagementPage,
    setEngagementPage,
    reviews: currentReviews.data,
    reviewsLoading: currentReviews.loading,
    certifications: currentCertifications.data,
    certificationsLoading: currentCertifications.loading,
    records: currentRecords.data,
    recordsLoading: currentRecords.loading,
    recordsError: currentRecords.error,
    profilePeriod,
    setProfilePeriod,
    recordsPeriod,
    setRecordsPeriod,
    refresh,
    actionSaving,
    actionResult,
    submitAction,
  };
}
