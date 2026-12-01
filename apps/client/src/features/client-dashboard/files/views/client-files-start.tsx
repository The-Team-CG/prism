"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronRight, LoaderCircle, Upload } from "lucide-react";
import type { PrismEvent } from "@prism/types";
import { useResource } from "@prism/portal-query";
import { Button } from "@prism/ui/components/button";
import { FileDownloadButton, FileFilterBar, FileNeededList, FileNeededRow, FileTable, FileTableRow, fileEventHref, useFileDrop } from "@prism/ui/file-library";
import { LoadingState } from "@prism/ui/components/loading-state";
import { formatPortalDate } from "@prism/ui/format-date";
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

export const ACCEPTED_FILES = ".pdf,.docx,.xlsx,.jpg,.jpeg,.png";
const PMCM_FILES_SHOWN = 8;
const ASKING_EVENTS_SHOWN = 2;
const EVENTS_SHOWN = 6;

function ShowMore({ hidden, open, onToggle, noun }: { hidden: number; open: boolean; onToggle: () => void; noun: string }) {
  if (hidden <= 0) return null;
  return <button type="button" className="justify-self-start text-sm font-semibold text-primary hover:underline" onClick={onToggle}>{open ? "Show fewer" : `Show ${hidden} more ${noun}`}</button>;
}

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
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby="client-files-needed" className="grid gap-3">
      <h2 id="client-files-needed" className="flex items-baseline gap-2 text-base font-semibold text-foreground">PMCM needs from you{total > 0 ? <span className="text-sm font-normal tabular-nums text-muted-foreground">{total}</span> : null}</h2>
      {requirements.status === "pending" ? <LoadingState label="Checking what PMCM asked for…" /> : null}
      {requirements.data && asking.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="size-4" aria-hidden="true" />Nothing needed from you right now.</p>
      ) : null}
      {(all ? asking : asking.slice(0, ASKING_EVENTS_SHOWN)).map((event) => <EventNeeds key={event.id} event={event} onOpen={onOpen} />)}
      <ShowMore hidden={asking.length - ASKING_EVENTS_SHOWN} open={all} onToggle={() => setAll((value) => !value)} noun={asking.length - ASKING_EVENTS_SHOWN === 1 ? "event" : "events"} />
    </section>
  );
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
  const [all, setAll] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const files = useMemo(
    () => clientFilesFromPmcm(stored.data ?? [], state?.documents ?? [], new Map(events.map((event) => [event.id, event.eventName]))),
    [stored.data, state, events],
  );
  const counts = countClientFiles(files);
  const shown = filterClientLibrary(files, filter, query);
  const visible = all ? shown : shown.slice(0, PMCM_FILES_SHOWN);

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
    <section aria-labelledby="client-files-from-pmcm" className="grid gap-3">
      <h2 id="client-files-from-pmcm" className="text-base font-semibold text-foreground">From PMCM</h2>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <FileFilterBar
          label="File categories"
          filters={FILTERS.filter((entry) => entry.id === "all" || counts[entry.id] > 0).map((entry) => ({ ...entry, count: counts[entry.id] }))}
          value={filter}
          onChange={setFilter}
          query={query}
          onQuery={setQuery}
          searchLabel="Search what PMCM sent"
        />
        {error ? <p role="alert" className="border-b border-border bg-danger-soft px-4 py-2 text-sm text-danger">{error}</p> : null}
        {stored.status === "pending" ? <LoadingState label="Loading files…" className="px-4 py-4" /> : null}
        {stored.status !== "pending" && shown.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">{query || filter !== "all" ? "Nothing matches." : "PMCM hasn't sent you any files yet."}</p> : null}
        {visible.length > 0 ? (
          <FileTable fromLabel="Event">
            {visible.map((file) => (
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
          </FileTable>
        ) : null}
        {shown.length > PMCM_FILES_SHOWN ? (
          <button type="button" className="w-full border-t border-border px-4 py-3 text-left text-sm font-semibold text-primary hover:bg-muted/50" onClick={() => setAll((value) => !value)}>
            {all ? "Show fewer" : `Show all ${shown.length}`}
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** Every event, one line each, to open its whole library. */
function ByEvent({ events, onOpen }: { events: PrismEvent[]; onOpen: (eventId: string) => void }) {
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby="client-files-by-event" className="grid gap-3">
      <h2 id="client-files-by-event" className="text-base font-semibold text-foreground">Every file, by event</h2>
      <ul className="overflow-hidden rounded-2xl border border-border bg-card">
        {(all ? events : events.slice(0, EVENTS_SHOWN)).map((event) => (
          <li key={event.id} className="border-b border-border last:border-b-0">
            <a
              href={fileEventHref(event.id)}
              onClick={(click) => { if (click.metaKey || click.ctrlKey) return; click.preventDefault(); onOpen(event.id); }}
              className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50"
            >
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">{event.eventName}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{event.eventDate ? formatPortalDate(event.eventDate) : "Date to be set"}</span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
      <ShowMore hidden={events.length - EVENTS_SHOWN} open={all} onToggle={() => setAll((value) => !value)} noun="events" />
    </section>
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
      <ByEvent events={events} onOpen={onOpen} />
    </div>
  );
}
