"use client";

import { useResource } from "@prism/portal-query";
import type { PrismAuthenticatedSession } from "@prism/types";
import { supplierUnreadNotices } from "../data/supplier-notifications-unread-resource";

export function useSupplierUnreadNotices(session: PrismAuthenticatedSession | null | undefined) {
  const state = useResource(supplierUnreadNotices, session ?? null);
  return state.status === "ready" ? state.data.unread : undefined;
}
