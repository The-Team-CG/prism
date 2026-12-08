"use client";

import { useEffect, useState } from "react";
import { downloadClientStoredFile } from "../use-cases/client-stored-file-actions";
import type { ClientLibraryFile } from "../model/client-file-library";
import { errorText } from "@prism/ui/error-text";

export type ClientFilePreview =
  | { status: "none" }
  | { status: "loading" }
  | { status: "ready"; url: string; kind: "pdf" | "image" }
  | { status: "error"; message: string };

export function clientFileHasPreview(file: Pick<ClientLibraryFile, "objectId" | "kind">) {
  return Boolean(file.objectId) && (file.kind === "pdf" || file.kind === "image");
}

export function useClientFilePreview(file: ClientLibraryFile | null): ClientFilePreview {
  const [preview, setPreview] = useState<ClientFilePreview>({ status: "none" });
  const objectId = file && clientFileHasPreview(file) ? file.objectId! : null;
  const kind = file?.kind === "pdf" ? "pdf" : "image";
  const imageType = file?.contentType?.startsWith("image/") ? file.contentType : "image/png";

  useEffect(() => {
    if (!objectId) {
      setPreview({ status: "none" });
      return;
    }
    let active = true;
    let url: string | null = null;
    setPreview({ status: "loading" });
    downloadClientStoredFile(objectId)
      .then(({ blob }) => {
        if (!active) return;
        url = URL.createObjectURL(new Blob([blob], { type: kind === "pdf" ? "application/pdf" : imageType }));
        setPreview({ status: "ready", url, kind });
      })
      .catch((reason) => {
        if (active) setPreview({ status: "error", message: errorText(reason, "This file couldn't be loaded.") });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [objectId, kind, imageType]);

  return preview;
}
