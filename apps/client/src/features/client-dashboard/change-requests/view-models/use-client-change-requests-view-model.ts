"use client";

import { useCallback, useState } from "react";
import type { SubmitScopeChangeRequestInput } from "@prism/types";
import { useInvalidate, useResource } from "@prism/portal-query";
import { clientEventChangeRequestsResource } from "../data/client-change-request-repository";
import { submitScopeChangeUseCase, withdrawScopeChangeUseCase } from "../use-cases/client-scope-change-use-cases";
import { errorText } from "@prism/ui/error-text";

export function useClientChangeRequestsViewModel(eventId: string, onChanged?: () => unknown) {
  const list = useResource(clientEventChangeRequestsResource, eventId);
  const invalidate = useInvalidate();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      await invalidate(clientEventChangeRequestsResource, eventId);
      void onChanged?.();
      return true;
    } catch (cause: unknown) {
      setActionError(errorText(cause, "The change request could not be saved."));
      return false;
    } finally {
      setBusy(false);
    }
  }, [eventId, invalidate, onChanged]);

  return {
    requests: list.status === "error" ? [] : list.data ?? [],
    status: list.status === "pending" ? ("loading" as const) : list.status,
    error: actionError ?? (list.status === "error" ? errorText(list.error, "Try again in a moment.") : null),
    retry: list.retry,
    busy,
    submitScopeChange: (draft: SubmitScopeChangeRequestInput) => run(() => submitScopeChangeUseCase(eventId, draft)),
    withdrawScopeChange: (requestId: string) => run(() => withdrawScopeChangeUseCase(eventId, requestId)),
  };
}
