"use client";

import { useState } from "react";
import type { PrismIssuedProposalSummary } from "@prism/types";
import { errorText } from "@prism/ui/error-text";
import { saveFile } from "@prism/ui/save-file";
import { useCanvaConnection } from "@/features/event-settings/canva/view-models/use-canva-connection";
import { proposalIssuerRepository } from "../data/proposal-issuer-repository";

export function useIssuedProposalFiles(eventId: string, proposal: PrismIssuedProposalSummary) {
  const canva = useCanvaConnection();
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pdfObjectId = proposal.pdfObjectId;

  async function downloadPdf() {
    if (!pdfObjectId) return;
    setDownloading(true);
    setError(null);
    try {
      saveFile(await proposalIssuerRepository.downloadPdf(pdfObjectId));
    } catch (cause) {
      setError(errorText(cause, "Could not download the proposal PDF."));
    } finally {
      setDownloading(false);
    }
  }

  return {
    canDownload: pdfObjectId !== null,
    downloading,
    downloadPdf,
    error,
    canvaReady: canva.proposalTemplateReady,
    openCanva: () => proposalIssuerRepository.canvaDesign(eventId),
  };
}
