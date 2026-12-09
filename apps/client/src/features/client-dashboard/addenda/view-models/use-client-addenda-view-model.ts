"use client";

import { useState } from "react";
import type { ConformeClientSignatureInput } from "@prism/types";
import { useInvalidate, useResource } from "@prism/portal-query";
import { clientAddendaRepository, clientEventAddendaResource, clientPostEventAddendaResource } from "../data/client-addenda-repository";
import { clientAddenda, type ClientAddendum } from "../model/client-addenda-rules";
import { signAddendumUseCase } from "../use-cases/sign-addendum";
import { errorText } from "@prism/ui/error-text";

export function useClientAddendaViewModel(eventId: string, onChanged?: () => unknown) {
  const change = useResource(clientEventAddendaResource, eventId);
  const postEvent = useResource(clientPostEventAddendaResource, eventId);
  const invalidate = useInvalidate();
  const [actionError, setActionError] = useState<string | null>(null);
  const [signingAddendumId, setSigningAddendumId] = useState<string | null>(null);

  async function sign(addendum: ClientAddendum, signature: ConformeClientSignatureInput): Promise<boolean> {
    if (signingAddendumId) return false;
    setSigningAddendumId(addendum.id);
    setActionError(null);
    try {
      await signAddendumUseCase(eventId, addendum, signature);
      await Promise.all([invalidate(clientEventAddendaResource, eventId), invalidate(clientPostEventAddendaResource, eventId)]);
      void onChanged?.();
      return true;
    } catch (cause) {
      setActionError(errorText(cause, "Unable to record your signature."));
      return false;
    } finally {
      setSigningAddendumId(null);
    }
  }

  const loading = change.status === "pending" || postEvent.status === "pending";
  const loadError = change.status === "error" ? change.error : postEvent.status === "error" ? postEvent.error : null;
  return {
    addenda: clientAddenda(change.data ?? [], postEvent.data ?? []),
    status: loading ? ("loading" as const) : loadError ? ("error" as const) : ("ready" as const),
    error: actionError ?? (loadError ? loadError.message || "Unable to load addenda." : null),
    signingAddendumId,
    sign,
    pdfUrl: (addendum: ClientAddendum) => clientAddendaRepository.pdfUrl(eventId, addendum),
  };
}
