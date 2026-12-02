"use client";

import { useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { pmcmDocumentRepository } from "../data/pmcm-document-repository";
import { pmcmEventStoredFiles } from "../data/pmcm-file-library-resources";
import { quoteRequestFileChoices } from "../model/pmcm-file-library";

/** UAT PRO-4: the event files PMCM can send with a quote request, and an upload for a file only suppliers get. */
export function useQuoteRequestFiles(eventId: string) {
  const invalidate = useInvalidate();
  const objects = useResource(pmcmEventStoredFiles, eventId);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Resolves to the new file's id, or null when the upload failed (the error is shown). */
  async function upload(file: File): Promise<string | null> {
    setUploading(true);
    setError(null);
    try {
      const stored = await pmcmDocumentRepository.uploadForSuppliers(file, eventId, globalThis.crypto.randomUUID());
      await invalidate(pmcmEventStoredFiles, eventId);
      return stored.id;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Could not upload ${file.name}. Try again.`);
      return null;
    } finally {
      setUploading(false);
    }
  }

  return { files: quoteRequestFileChoices(objects.data ?? []), uploading, error, upload };
}

export type QuoteRequestFilesViewModel = ReturnType<typeof useQuoteRequestFiles>;
