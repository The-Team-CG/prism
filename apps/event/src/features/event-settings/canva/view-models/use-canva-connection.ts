"use client";

import { useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { errorText } from "@prism/ui/error-text";
import { canvaConnection, canvaRepository } from "../data/canva-repository";

export function useCanvaConnection() {
  const state = useResource(canvaConnection, "signed-in");
  const invalidate = useInvalidate();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setActionError(null);
    try { await action(); } catch (caught) { setActionError(errorText(caught, "Canva request failed.")); } finally { setBusy(false); }
  }

  const connection = state.data ?? null;
  return {
    connection,
    loading: state.status === "pending",
    error: actionError ?? (state.status === "error" ? errorText(state.error, "Could not check the Canva connection.") : null),
    busy,
    proposalTemplateReady: Boolean(connection?.connected && connection.templates.proposal),
    connect: () => run(async () => { window.location.assign((await canvaRepository.authorize()).url); }),
    disconnect: () => run(async () => { await canvaRepository.disconnect(); await invalidate(canvaConnection, "signed-in"); }),
  };
}
