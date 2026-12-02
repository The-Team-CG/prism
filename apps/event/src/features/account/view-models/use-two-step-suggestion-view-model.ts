"use client";

import { useResource } from "@prism/portal-query";
import { eventCurrentUserResource } from "../data/event-account-repository";

export function useTwoStepSuggestionViewModel() {
  const me = useResource(eventCurrentUserResource, undefined);
  return { accountId: me.data?.id, enabled: me.data?.twoFactorEnabled };
}
