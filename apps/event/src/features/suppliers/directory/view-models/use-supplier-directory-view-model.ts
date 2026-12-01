"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  pmcmSupplierDirectoryQuerySchema,
  type PmcmSupplierDirectoryQuery,
  type PrismPmcmSupplierDirectoryPage,
  type PrismSupplierCategory,
} from "@prism/types";
import type { EventSession } from "@/app/lib/session";
import { normalizeSupplierDirectoryQuery } from "../model/suppliers-directory-rules";
import { loadSupplierCategories, loadSupplierDirectory } from "../use-cases/load-supplier-directory";
import { submitSupplierAction, type SupplierActionDraft } from "../use-cases/submit-supplier-action";
import type { SupplierActionResult } from "../use-cases/save-supplier-action";
import { FRESH_FOR_MS, actorKey, initialReadState, isAuthorizationError, privateRead, readError, type ReadState } from "./supplier-read-state";

function routeQueryString(query: PmcmSupplierDirectoryQuery) {
  const params = new URLSearchParams();
  params.set("q", query.q);
  if (query.categoryId) params.set("categoryId", query.categoryId);
  if (query.tier) params.set("tier", query.tier);
  params.set("rating", query.rating);
  params.set("sort", query.sort);
  params.set("direction", query.direction);
  params.set("page", String(query.page));
  params.set("pageSize", String(query.pageSize));
  return params.toString();
}

/**
 * Settles one router-reported URL against the URLs this view wrote. A URL the view wrote earlier than its latest
 * write is superseded: adopting it would undo a newer change. A URL the view never wrote is outside navigation,
 * which wins and clears the pending writes.
 */
export function isSupersededUrlWrite(pending: string[], incoming: string) {
  const index = pending.indexOf(incoming);
  if (index < 0) {
    pending.length = 0;
    return false;
  }
  pending.splice(0, index + 1);
  return pending.length > 0;
}

/** The supplier directory: its filters in the URL, the page of suppliers they match, and adding a supplier. */
export function useSupplierDirectoryViewModel({ session }: { session: EventSession | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const ownerKey = actorKey(session);
  const canRead = session?.role === "pmcm-admin";
  const [categories, setCategories] = useState<PrismSupplierCategory[]>([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [query, setQuery] = useState<PmcmSupplierDirectoryQuery>(() => pmcmSupplierDirectoryQuerySchema.parse({}));
  const queryRef = useRef(query);
  const [searchDraft, setSearchDraft] = useState("");
  const [directoryState, setDirectoryState] = useState<ReadState<PrismPmcmSupplierDirectoryPage>>(initialReadState);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [actionSaving, setActionSaving] = useState(false);
  const [actionResult, setActionResult] = useState<SupplierActionResult | null>(null);
  const lastRefreshAt = useRef(0);
  const activeRequestIds = useRef<Record<string, number>>({});
  const refreshController = useRef<AbortController | null>(null);
  // URLs this view wrote and the router has not reported back yet, oldest first.
  const pendingUrlWrites = useRef<string[]>([]);
  const settledUrl = useRef<string | null>(null);

  const routeQuery = useMemo(() => normalizeSupplierDirectoryQuery(new URLSearchParams(searchKey)), [searchKey]);

  const currentDirectory = privateRead(directoryState, ownerKey);

  function replaceUrl(nextQuery: PmcmSupplierDirectoryQuery) {
    const queryString = routeQueryString(nextQuery);
    pendingUrlWrites.current.push(queryString);
    router.replace(`${pathname}?${queryString}`, { scroll: false });
  }

  const updateQuery = useCallback((patch: Partial<PmcmSupplierDirectoryQuery>) => {
    const next = pmcmSupplierDirectoryQuerySchema.parse({ ...queryRef.current, ...patch });
    queryRef.current = next;
    setQuery(next);
    replaceUrl(next);
  }, [pathname, router]);

  const clearPrivateReads = useCallback(() => {
    activeRequestIds.current.directory = (activeRequestIds.current.directory ?? 0) + 1;
    setDirectoryState(initialReadState());
  }, []);

  useEffect(() => {
    if (!canRead || !ownerKey) {
      setCategories([]);
      setCategoriesLoaded(false);
      clearPrivateReads();
      return;
    }
    const controller = new AbortController();
    setCategoriesLoaded(false);
    loadSupplierCategories(controller.signal)
      .then((result) => {
        setCategories(result);
        setCategoriesError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setCategoriesError(readError(error));
        if (isAuthorizationError(error)) clearPrivateReads();
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoriesLoaded(true);
      });
    return () => controller.abort();
  }, [canRead, ownerKey, clearPrivateReads]);

  useEffect(() => {
    if (!categoriesLoaded) return;
    const reportedUrl = routeQueryString(routeQuery);
    // This effect also re-runs when categories finish loading. A URL already settled must not be settled again:
    // its pending entry is gone by then, so it would be mistaken for outside navigation and undo a newer change.
    if (reportedUrl === settledUrl.current) return;
    settledUrl.current = reportedUrl;
    if (isSupersededUrlWrite(pendingUrlWrites.current, reportedUrl)) return;
    queryRef.current = routeQuery;
    setQuery((current) => Object.keys(routeQuery).every((key) => current[key as keyof PmcmSupplierDirectoryQuery] === routeQuery[key as keyof PmcmSupplierDirectoryQuery]) ? current : routeQuery);
  }, [categoriesLoaded, routeQuery]);

  useEffect(() => {
    if (categoriesLoaded) setSearchDraft(routeQuery.q);
  }, [categoriesLoaded, routeQuery.q]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (searchDraft !== queryRef.current.q) updateQuery({ q: searchDraft, page: 0 });
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [searchDraft, updateQuery]);

  useEffect(() => {
    if (!canRead || !ownerKey || !categoriesLoaded) return;
    const requestKey = "directory";
    const requestId = (activeRequestIds.current[requestKey] ?? 0) + 1;
    activeRequestIds.current[requestKey] = requestId;
    const controller = new AbortController();
    setDirectoryState((current) => ({
      key: ownerKey,
      data: current.key === ownerKey ? current.data : null,
      loading: true,
      error: null,
    }));
    loadSupplierDirectory(query, controller.signal)
      .then((data) => {
        if (controller.signal.aborted || activeRequestIds.current[requestKey] !== requestId) return;
        setDirectoryState({ key: ownerKey, data, loading: false, error: null });
        lastRefreshAt.current = Date.now();
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || activeRequestIds.current[requestKey] !== requestId) return;
        if (isAuthorizationError(error)) {
          clearPrivateReads();
          setDirectoryState(initialReadState());
          return;
        }
        setDirectoryState((current) => ({
          key: ownerKey,
          data: current.key === ownerKey ? current.data : null,
          loading: false,
          error: readError(error),
        }));
      });
    return () => controller.abort();
  }, [canRead, ownerKey, categoriesLoaded, query, refreshVersion, clearPrivateReads]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefreshAt.current >= FRESH_FOR_MS) {
        setRefreshVersion((version) => version + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  const refresh = useCallback(async () => {
    if (!canRead || !ownerKey) return;
    refreshController.current?.abort();
    const controller = new AbortController();
    refreshController.current = controller;
    const requestId = (activeRequestIds.current.directory ?? 0) + 1;
    activeRequestIds.current.directory = requestId;
    setDirectoryState((current) => ({ key: ownerKey, data: current.key === ownerKey ? current.data : null, loading: true, error: null }));
    try {
      const data = await loadSupplierDirectory(queryRef.current, controller.signal);
      if (controller.signal.aborted || activeRequestIds.current.directory !== requestId) return;
      setDirectoryState({ key: ownerKey, data, loading: false, error: null });
    } catch (error) {
      if (controller.signal.aborted || activeRequestIds.current.directory !== requestId) return;
      if (isAuthorizationError(error)) clearPrivateReads();
      else setDirectoryState((current) => ({ key: ownerKey, data: current.key === ownerKey ? current.data : null, loading: false, error: readError(error) }));
      throw error;
    }
    lastRefreshAt.current = Date.now();
    setActionResult((current) => current?.saved && current.refreshFailed ? { saved: true, refreshFailed: false } : current);
  }, [canRead, ownerKey, clearPrivateReads]);

  const submitAction = useCallback(async (action: SupplierActionDraft) => {
    if (!canRead) return { saved: false, message: "PMCM access is required." } as const;
    setActionSaving(true);
    setActionResult(null);
    try {
      const result = await submitSupplierAction(action, { refresh, eligibleReviewEventIds: [], eligiblePromotionEventIds: [] });
      setActionResult(result);
      return result;
    } finally {
      setActionSaving(false);
    }
  }, [canRead, refresh]);

  return {
    canRead,
    query,
    searchDraft,
    setSearchDraft,
    updateQuery,
    categories,
    categoriesLoaded,
    categoriesError,
    directory: currentDirectory.data,
    directoryLoading: currentDirectory.loading || (!currentDirectory.data && canRead),
    directoryError: currentDirectory.error,
    refresh,
    actionSaving,
    actionResult,
    submitAction,
  };
}
