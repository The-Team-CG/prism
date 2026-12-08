"use client";

import { useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { pmcmDocumentRepository } from "../data/pmcm-document-repository";
import { pmcmEventStoredFiles } from "../data/pmcm-file-library-resources";
import { quoteRequestFileChoices } from "../model/pmcm-file-library";
import { errorText } from "@prism/ui/error-text";

export function useQuoteRequestFiles(eventId: string) {
  const invalidate = useInvalidate();
  const objects = useResource(pmcmEventStoredFiles, eventId);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File): Promise<string | null> {
    setUploading(true);
    setError(null);
    try {
      const stored = await pmcmDocumentRepository.uploadForSuppliers(file, eventId, globalThis.crypto.randomUUID());
      await invalidate(pmcmEventStoredFiles, eventId);
      return stored.id;
    } catch (reason) {
      setError(errorText(reason, `Couldn't upload ${file.name}. Try again.`));
      return null;
    } finally {
      setUploading(false);
    }
  }

  return { files: quoteRequestFileChoices(objects.data ?? []), uploading, error, upload };
}

export type QuoteRequestFilesViewModel = ReturnType<typeof useQuoteRequestFiles>;
