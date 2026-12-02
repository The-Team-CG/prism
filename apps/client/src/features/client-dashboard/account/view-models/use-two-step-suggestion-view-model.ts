"use client";

import { useResource } from "@prism/portal-query";
import { clientCurrentUserResource } from "../data/client-account-repository";

/** Whether to suggest two-step sign-in: the signed-in account, and whether it already has it on. */
export function useTwoStepSuggestionViewModel() {
  const me = useResource(clientCurrentUserResource, undefined);
  return { accountId: me.data?.id, enabled: me.data?.twoFactorEnabled };
}
