"use client";

import { useResource } from "@prism/portal-query";
import type { PrismAuthenticatedSession } from "@prism/types";
import { supplierUnreadMessages } from "../data/supplier-messages-unread-resource";

export function useSupplierUnreadMessages(session: PrismAuthenticatedSession | null | undefined) {
  const state = useResource(supplierUnreadMessages, session ?? null);
  return state.status === "ready" ? state.data.unread : undefined;
}
