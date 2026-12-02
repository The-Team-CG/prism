"use client";

import { useMemo, useState } from "react";
import { LoaderCircle, Upload } from "lucide-react";
import type { PrismEvent } from "@prism/types";
import { CLIENT_DOCUMENT_UPLOAD_EXTENSIONS, uploadAcceptAttribute, uploadExtensionsLabel } from "@prism/types";
import { useResource } from "@prism/portal-query";
import { Button } from "@prism/ui/components/button";
import { FileDownloadButton, FileEventList, FileNeededList, FileNeededRow, FileStartList, FileStartNeeded, FileTableRow, useFileDrop } from "@prism/ui/file-library";
import { useClientWorkspace } from "../../workspace/shared";
import { isPastClientEvent } from "../../home/model/client-home-summary";
import { clientAccountFileRequirements, clientAccountStoredFiles } from "../data/client-file-library-resources";
import { clientFileTally, clientRequirementReviewLabel, type ClientDocumentChecklistRow } from "../model/client-document-checklist";
import { CLIENT_FILE_CATEGORIES, clientFilesFromPmcm, countClientFiles, filterClientLibrary, type ClientFileFilter } from "../model/client-file-library";
import { fileRequirementDueSummary } from "../model/file-requirement-due-summary";
import { useClientFileLibraryViewModel, type ClientFileLibraryViewModel } from "../view-models/use-client-file-library-view-model";
import { saveDownload } from "../view-models/save-download";
import { downloadClientStoredFile } from "../use-cases/client-stored-file-actions";
import { ClientFileReuseDialog } from "./client-file-reuse-dialog";

/** UAT 7.3: the types the API accepts for a client document, said once for the picker and the hint beside Upload. */
export const ACCEPTED_FILES = uploadAcceptAttribute(CLIENT_DOCUMENT_UPLOAD_EXTENSIONS);
export const ACCEPTED_FILES_LABEL = uploadExtensionsLabel(CLIENT_DOCUMENT_UPLOAD_EXTENSIONS);

function NeededRowActions({ row, vm }: { row: ClientDocumentChecklistRow; vm: ClientFileLibraryViewModel }) {
  const { requirement } = row;
  const replacing = Boolean(row.file) || requirement.validationStatus === "rejected";
  return (
    <>
      {vm.events.length > 1 ? (
        <Button type="button" size="sm" variant="outline" onClick={() => vm.openReuse(requirement.key, requirement.label)} disabled={vm.busy}>
          Use existing<span className="sr-only"> file for {requirement.label}</span>
        </Button>
      ) : null}
      <Button type="button" size="sm" onClick={() => vm.startUpload(requirement.key)} disabled={vm.busy}>
        <Upload className="size-4" aria-hidden="true" />
        {replacing ? "Replace" : "Upload"}
        <span className="sr-only"> {requirement.label}</span>
      </Button>
    </>
  );
}

/** One file PMCM asked for: what it is, when it is due, and a drop zone that sends a file for it. */
export function NeededRow({ row, vm }: { row: ClientDocumentChecklistRow; vm: ClientFileLibraryViewModel }) {
  const { requirement } = row;
  const drop = useFileDrop((files) => void vm.uploadFiles(files, requirement.key), vm.canUpload && !vm.busy);
  return (
    <FileNeededRow
      label={requirement.label}
      detail={`${clientRequirementReviewLabel(row)} · ${fileRequirementDueSummary(requirement)}`}
      urgent={requirement.validationStatus === "rejected" || Boolean(requirement.overdue)}
      instructions={requirement.instructions}
      note={requirement.validationStatus === "rejected" ? requirement.reviewReason : undefined}
      drop={drop}
      actions={vm.canUpload ? <NeededRowActions row={row} vm={vm} /> : undefined}
    />
  );
}

/** Upload progress, the latest error, and the latest confirmation. */
export function UploadStatus({ vm }: { vm: ClientFileLibraryViewModel }) {
  const error = vm.error ?? vm.loadError;
  return (
    <>
      {vm.progress ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          {vm.progress.total > 1 ? `Uploading ${vm.progress.done + 1} of ${vm.progress.total}: ` : "Uploading "}
          <span className="truncate text-foreground">{vm.progress.current}</span>
        </p>
      ) : null}
      {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      {vm.notice ? <p role="status" className="text-sm text-success">{vm.notice}</p> : null}
    </>
  );
}

/** One event's open file requests, sent from here with the same upload as the event's own library. */
function EventNeeds({ event, onOpen }: { event: PrismEvent; onOpen: (eventId: string) => void }) {
  const vm = useClientFileLibraryViewModel(event.id, onOpen);
  if (vm.neededLoading || vm.needed.length === 0) return vm.notice ? <UploadStatus vm={vm} /> : null;
  return (
    <div className="grid gap-2">
      <input
        ref={vm.inputRef}
        className="sr-only"
        type="file"
        tabIndex={-1}
        aria-label={`Choose a file for ${event.eventName}`}
        accept={ACCEPTED_FILES}
        onChange={(change) => vm.uploadPicked(change.currentTarget.files)}
        disabled={vm.busy}
      />
      <UploadStatus vm={vm} />
      <FileNeededList id={`client-files-needed-${event.id}`} count={vm.needed.length} title={event.eventName}>
        {vm.needed.map((row) => <NeededRow key={row.requirement.key} row={row} vm={vm} />)}
      </FileNeededList>
      <ClientFileReuseDialog vm={vm} />
    </div>
  );
}

function NeededFromYou({ events, onOpen }: { events: PrismEvent[]; onOpen: (eventId: string) => void }) {
  const key = events.map((event) => event.id).sort().join(",");
  const requirements = useResource(clientAccountFileRequirements, key || null);
  const open = useMemo(() => new Map((requirements.data ?? []).map((entry) => [entry.eventId, clientFileTally(entry.items).open])), [requirements.data]);
  const asking = events.filter((event) => (open.get(event.id) ?? 0) > 0);
  const total = asking.reduce((sum, event) => sum + (open.get(event.id) ?? 0), 0);
  return <FileStartNeeded id="client-files-needed" count={total} loading={requirements.status === "pending"} groups={asking.map((event) => <EventNeeds key={event.id} event={event} onOpen={onOpen} />)} />;
}

const FILTERS: ReadonlyArray<{ id: ClientFileFilter; label: string }> = [
  { id: "all", label: "All" },
  ...CLIENT_FILE_CATEGORIES.map((category) => ({ id: category.id, label: category.label })),
  { id: "other", label: "Other" },
];

/** What PMCM sent across every event, newest first, filtered by shelf; opening one opens its event's library. */
function FromPmcm({ events, onOpen }: { events: PrismEvent[]; onOpen: (eventId: string) => void }) {
  const { state } = useClientWorkspace();
  const stored = useResource(clientAccountStoredFiles, events.map((event) => event.id).sort().join(",") || null);
  const [filter, setFilter] = useState<ClientFileFilter>("all");
  const [query, setQuery] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const files = useMemo(
    () => clientFilesFromPmcm(stored.data ?? [], state?.documents ?? [], new Map(events.map((event) => [event.id, event.eventName]))),
    [stored.data, state, events],
  );
  const counts = countClientFiles(files);
  const shown = filterClientLibrary(files, filter, query);

  async function download(objectId: string) {
    setDownloading(objectId);
    setError(null);
    try {
      saveDownload(await downloadClientStoredFile(objectId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to download this file.");
    } finally {
      setDownloading(null);
    }
  }

  return (
    <>
      {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <FileStartList
        id="client-files-from-pmcm"
        title="From PMCM"
        filters={FILTERS.filter((entry) => entry.id === "all" || counts[entry.id] > 0).map((entry) => ({ ...entry, count: counts[entry.id] }))}
        filter={filter}
        onFilter={setFilter}
        query={query}
        onQuery={setQuery}
        searchLabel="Search what PMCM sent"
        loading={stored.status === "pending"}
        empty={query || filter !== "all" ? "Nothing matches." : "PMCM hasn't sent you any files yet."}
        rows={shown.map((file) => (
          <FileTableRow
            key={`${file.eventId}:${file.id}`}
            kind={file.kind}
            name={file.name}
            from={file.eventName}
            addedAt={file.addedAt}
            size={file.size}
            status={{ label: file.status, tone: file.tone }}
            onOpen={() => onOpen(file.eventId!)}
            action={file.objectId ? <FileDownloadButton label={`Download ${file.name}`} busy={downloading === file.objectId} disabled={downloading !== null} onClick={() => void download(file.objectId!)} /> : null}
          />
        ))}
      />
    </>
  );
}

/**
 * Files' start page across every event: the files PMCM still needs, each with a drop zone, then what PMCM sent,
 * then each event's whole library one click away.
 */
export function ClientFilesStart({ events, onOpen }: { events: PrismEvent[]; onOpen: (eventId: string) => void }) {
  return (
    <div className="grid gap-8">
      <NeededFromYou events={events.filter((event) => !isPastClientEvent(event))} onOpen={onOpen} />
      <FromPmcm events={events} onOpen={onOpen} />
      <FileEventList events={events.map((event) => ({ id: event.id, name: event.eventName, date: event.eventDate ?? null }))} onOpen={onOpen} />
    </div>
  );
}
