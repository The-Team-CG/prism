"use client";

import { useResource } from "@prism/portal-query";
import { eventCurrentUserResource } from "../data/event-account-repository";

/** Whether to suggest two-step sign-in: the signed-in account, and whether it already has it on. */
export function useTwoStepSuggestionViewModel() {
  const me = useResource(eventCurrentUserResource, undefined);
  return { accountId: me.data?.id, enabled: me.data?.twoFactorEnabled };
}
