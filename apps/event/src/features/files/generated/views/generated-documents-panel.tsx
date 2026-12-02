"use client";

import { useMemo } from "react";
import { useResource } from "@prism/portal-query";
import { FileDownloadButton, FileLibraryPanel, FileTable, FileTableRow } from "@prism/ui/file-library";
import { generatedDocumentLinks, pmcmGeneratedDocuments } from "../data/generated-documents-resource";
import { buildGeneratedDocuments } from "../model/generated-documents";

/** The API sends each PDF as an attachment, so following the link saves it without leaving the page. */
function download(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.click();
}

/** The PDFs P.R.I.S.M. draws up for an event, beside the files people shared. Nothing shows until there is one. */
export function GeneratedDocumentsPanel({ eventId, inquiryId }: { eventId: string; inquiryId: string }) {
  const sources = useResource(pmcmGeneratedDocuments, { eventId, inquiryId });
  const documents = useMemo(
    () => (sources.data ? buildGeneratedDocuments(sources.data, generatedDocumentLinks(eventId, inquiryId)) : []),
    [sources.data, eventId, inquiryId],
  );
  if (sources.error) return <p role="alert" className="text-sm text-destructive">The conforme and addenda could not be loaded. Reload to try again.</p>;
  if (!documents.length) return null;
  return (
    <FileLibraryPanel
      title="Made by P.R.I.S.M."
      description="The conforme and addenda as PDFs, with every signature so far."
      files={
        <FileTable>
          {documents.map((file) => (
            <FileTableRow
              key={file.id}
              kind="pdf"
              name={file.name}
              detail={file.detail}
              from="PMCM"
              addedAt={file.addedAt}
              status={file.status}
              onOpen={() => download(file.href)}
              action={<FileDownloadButton label={`Download ${file.name}`} onClick={() => download(file.href)} />}
            />
          ))}
        </FileTable>
      }
    />
  );
}
