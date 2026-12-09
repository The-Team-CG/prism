"use client";

import { useEffect, useState } from "react";
import type { PrismIssuedProposalSummary } from "@prism/types";
import { errorText } from "@prism/ui/error-text";
import { proposalIssuerRepository } from "../data/proposal-issuer-repository";

function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function useIssuedProposalFiles(eventId: string, proposal: PrismIssuedProposalSummary | null) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canvaReady, setCanvaReady] = useState(false);

  useEffect(() => {
    let current = true;
    void proposalIssuerRepository.canvaConnection()
      .then((connection) => { if (current) setCanvaReady(connection.connected && connection.templates.proposal); })
      .catch(() => { if (current) setCanvaReady(false); });
    return () => { current = false; };
  }, []);

  async function downloadPdf() {
    if (!proposal?.pdfObjectId) return;
    setDownloading(true);
    setError(null);
    try {
      const file = await proposalIssuerRepository.downloadPdf(proposal.pdfObjectId);
      saveFile(file.blob, `proposal-v${proposal.versionNumber}.pdf`);
    } catch (cause) {
      setError(errorText(cause, "Could not download the proposal PDF."));
    } finally {
      setDownloading(false);
    }
  }

  return {
    canDownload: Boolean(proposal?.pdfObjectId),
    downloading,
    downloadPdf,
    error,
    canvaReady,
    openCanva: () => proposalIssuerRepository.canvaDesign(eventId),
  };
}
