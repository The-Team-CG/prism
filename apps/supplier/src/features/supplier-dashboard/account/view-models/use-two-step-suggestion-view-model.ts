"use client";

import { useResource } from "@prism/portal-query";
import { supplierCurrentUserResource } from "../data/supplier-account-repository";

export function useTwoStepSuggestionViewModel() {
  const me = useResource(supplierCurrentUserResource, undefined);
  return { accountId: me.data?.id, enabled: me.data?.twoFactorEnabled };
}
