"use client";

import { Download } from "lucide-react";
import { formatFileSize } from "@prism/ui/file-library";
import { quoteRequestFileUrl } from "../../data/quote-request-files-resource";
import { useQuoteRequestFiles } from "../../view-models/use-quote-request-files";

/** UAT PRO-4: the files PMCM attached to the request, each a plain download link. Nothing shows when there are none. */
export function QuoteRequestFiles({ requestId }: { requestId: string }) {
  const files = useQuoteRequestFiles(requestId);
  if (!files.length) return null;
  return (
    <section aria-label="Files from PMCM" className="grid gap-1.5 text-sm">
      <h3 className="text-sm font-semibold text-foreground">Files from PMCM</h3>
      <ul className="grid gap-1">
        {files.map((file) => (
          <li key={file.id}>
            <a href={quoteRequestFileUrl(requestId, file.id)} download={file.fileName} className="inline-flex max-w-full items-center gap-1.5 text-primary hover:underline">
              <Download className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{file.fileName}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatFileSize(file.byteSize)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
