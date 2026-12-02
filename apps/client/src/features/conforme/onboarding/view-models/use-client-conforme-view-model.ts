"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { conformeClientSignatureSchema, type PrismConformeExecution, type PrismSignatureMark } from "@prism/types";
import { hasStoredClientSession } from "@/lib/prism-api";
import { clientConformeRepository } from "../data/client-conforme-repository";

/**
 * UAT 5.2: the client reads the conforme PMCM signed and signs its conforme page: their signature, name, designation
 * and company address. Signing completes it and opens the full event workspace.
 */
export function useClientConformeViewModel() {
  const router = useRouter();
  const [executions, setExecutions] = useState<PrismConformeExecution[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [representativeName, setRepresentativeName] = useState("");
  const [designation, setDesignation] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [mark, setMark] = useState<PrismSignatureMark | null>(null);

  useEffect(() => {
    if (!hasStoredClientSession()) {
      router.replace("/sign-in?next=/conforme");
      return;
    }
    let active = true;
    clientConformeRepository.load()
      .then((snapshot) => {
        if (!active) return;
        setExecutions(snapshot.executions);
        setSelectedId(snapshot.executions[0]?.id ?? null);
        const document = snapshot.executions[0]?.document;
        if (document?.kind === "quotation") setRepresentativeName(document.client.contactName);
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load your conforme."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [router]);

  const execution = executions.find((candidate) => candidate.id === selectedId) ?? null;
  const signature = conformeClientSignatureSchema.safeParse({ mark, representativeName, designation, companyAddress });

  async function sign() {
    if (!execution || !signature.success || signing) return;
    setSigning(true);
    setError(null);
    try {
      const signed = await clientConformeRepository.sign(execution, signature.data);
      setExecutions((current) => current.map((candidate) => (candidate.id === signed.id ? signed : candidate)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to record your signature.");
    } finally {
      setSigning(false);
    }
  }

  return {
    busy, signing, error, executions, execution, selectedId, setSelectedId,
    representativeName, setRepresentativeName, designation, setDesignation, companyAddress, setCompanyAddress, mark, setMark,
    canSign: signature.success && !signing,
    sign,
    pdfUrl: clientConformeRepository.pdfUrl(),
  };
}

export type ClientConformeViewModel = ReturnType<typeof useClientConformeViewModel>;
