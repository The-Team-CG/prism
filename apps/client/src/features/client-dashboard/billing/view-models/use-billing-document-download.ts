"use client";

import { useState } from "react";
import type { PrismFile } from "@prism/api-client";
import { errorText } from "@prism/ui/error-text";
import { saveFile } from "@prism/ui/save-file";

export function useBillingDocumentDownload() {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function download(key: string, fetchFile: () => Promise<PrismFile>) {
    setBusyKey(key);
    setError(null);
    try {
      saveFile(await fetchFile());
    } catch (cause) {
      setError(errorText(cause, "Could not download the document."));
    } finally {
      setBusyKey(null);
    }
  }
  return { busyKey, error, download };
}

export type BillingDocumentDownload = ReturnType<typeof useBillingDocumentDownload>;
