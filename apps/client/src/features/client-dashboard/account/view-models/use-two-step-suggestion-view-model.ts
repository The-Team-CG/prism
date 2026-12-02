"use client";

import { useResource } from "@prism/portal-query";
import { clientCurrentUserResource } from "../data/client-account-repository";

export function useTwoStepSuggestionViewModel() {
  const me = useResource(clientCurrentUserResource, undefined);
  return { accountId: me.data?.id, enabled: me.data?.twoFactorEnabled };
}
