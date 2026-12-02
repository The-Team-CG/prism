"use client";

import { useEffect, useState } from "react";
import { conformeClientSignatureSchema, type PrismSignatureMark } from "@prism/types";
import { useInvalidate, useResource } from "@prism/portal-query";
import { useClientAddendaViewModel } from "../../../client-dashboard/addenda/view-models/use-client-addenda-view-model";
import { clientEventConformeRepository, clientEventConformeResource } from "../data/client-event-conforme-repository";
import { agreementHistory } from "../model/client-agreement-history";

/**
 * One event's conforme in its own tab (UAT 5.2): the client reads the version PMCM signed and signs it there, which
 * opens the full workspace. Once signed, the tab keeps the conforme and every addendum after it. `onSigned` reloads
 * the workspace so the portal opens around the client.
 */
export function useClientEventConformeViewModel(eventId: string, onSigned: () => Promise<void>) {
  const conforme = useResource(clientEventConformeResource, eventId);
  const addenda = useClientAddendaViewModel(eventId);
  const invalidate = useInvalidate();
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);
  const [representativeName, setRepresentativeName] = useState("");
  const [designation, setDesignation] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [mark, setMark] = useState<PrismSignatureMark | null>(null);

  const execution = conforme.data ?? null;
  const contactName = execution?.document.kind === "quotation" ? execution.document.client.contactName : "";
  useEffect(() => { if (contactName) setRepresentativeName((current) => current || contactName); }, [contactName]);

  const signature = conformeClientSignatureSchema.safeParse({ mark, representativeName, designation, companyAddress });

  async function sign() {
    if (!execution || !signature.success || signing) return;
    setSigning(true);
    setSignError(null);
    try {
      await clientEventConformeRepository.sign(execution, signature.data);
      await invalidate(clientEventConformeResource, eventId);
      await onSigned();
    } catch (reason) {
      setSignError(reason instanceof Error ? reason.message : "Unable to record your signature.");
    } finally {
      setSigning(false);
    }
  }

  const history = execution ? agreementHistory(execution, addenda.addenda) : [];
  return {
    status: conforme.status === "pending" ? ("loading" as const) : conforme.status === "error" ? ("error" as const) : ("ready" as const),
    loadError: conforme.status === "error" ? conforme.error?.message || "Unable to load the conforme." : null,
    signError,
    execution,
    awaitingClient: execution?.status === "awaiting_client",
    approver: execution?.signatures.find((entry) => entry.actorRole === "pmcm") ?? null,
    client: execution?.signatures.find((entry) => entry.actorRole === "client") ?? null,
    history,
    waitingAddendum: addenda.addenda.find((addendum) => addendum.awaitsClient) ?? null,
    pdfUrl: clientEventConformeRepository.pdfUrl(eventId),
    form: { representativeName, setRepresentativeName, designation, setDesignation, companyAddress, setCompanyAddress, mark, setMark },
    canSign: signature.success && !signing,
    signing,
    sign,
  };
}

export type ClientEventConformeViewModel = ReturnType<typeof useClientEventConformeViewModel>;
