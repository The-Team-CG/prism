"use client";

import { useState } from "react";
import { clientStoredFilesRepository } from "../../files/data/client-stored-files-repository";
import { errorText } from "@prism/ui/error-text";
import { saveFile } from "@prism/ui/save-file";

export function useClientStatementDownload() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download(objectId?: string | null, fileName = "billing-statement.pdf") {
    if (!objectId) return;
    setBusy(true);
    setError("");
    try {
      const file = await clientStoredFilesRepository.download(objectId);
      saveFile({ blob: file.blob, fileName: file.fileName || fileName });
    } catch (cause) {
      setError(errorText(cause, "Unable to download the billing statement."));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, download };
}
