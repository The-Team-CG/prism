"use client";

import { BellRing, FileCheck2 } from "lucide-react";
import { useState } from "react";
import type { PrismFileRequirementItem } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import { LoadingState } from "@prism/ui/components/loading-state";
import { ChecklistPicker, checklistLabel } from "@/features/files/checklists";
import { useFileRequirementsMatrixViewModel } from "../view-models/use-file-requirements-matrix-view-model";
import { useFileRequirementEditorViewModel } from "../view-models/use-file-requirement-editor-view-model";
import {
  FILE_REQUESTS_HELP_COPY,
  fileRequestAudience,
  fileRequestAwaited,
  fileRequestDue,
  fileRequestOwner,
  fileRequestStatus,
  fileRequestSummary,
  fileRequestUploads,
  requestedFiles,
  sortFileRequirementItems,
  supplierProgress,
} from "../model/file-requirements-matrix-rules";
import { FileRequirementEditorForm } from "./file-requirement-editor-form";

type Supplier = { supplierId: string; supplierName: string };
type FileRequirementEditor = ReturnType<typeof useFileRequirementEditorViewModel>;

const STATUS_TONE = { attention: "text-attention", primary: "text-primary", success: "text-success" } as const;

function RequestStatus({ item }: { item: Parameters<typeof fileRequestStatus>[0] }) {
  const status = fileRequestStatus(item);
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${STATUS_TONE[status.tone]}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />{status.label}
    </span>
  );
}

/** "From the Corporate event checklist: 4 files", when the event's requests came from one. */
function checklistLine(items: PrismFileRequirementItem[]) {
  const counts = new Map<string, number>();
  for (const item of items) if (item.fromChecklist) counts.set(item.fromChecklist, (counts.get(item.fromChecklist) ?? 0) + 1);
  if (counts.size === 0) return null;
  return [...counts].map(([kind, count]) => `From the ${checklistLabel(kind)} checklist: ${count} file${count === 1 ? "" : "s"}`).join(" · ");
}

/** The panel's title and help, how the requests stand, where they came from, and the ways to add one. */
function PanelHeader({ items, canAdd, onPickChecklist, onAsk }: { items: PrismFileRequirementItem[]; canAdd: boolean; onPickChecklist: () => void; onAsk: () => void }) {
  const summary = fileRequestSummary(items);
  const fromChecklist = checklistLine(items);
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-4">
      <div>
        <div className="flex items-center gap-2">
          <FileCheck2 className="size-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">Files we&apos;re waiting on</h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{FILE_REQUESTS_HELP_COPY}</p>
        {summary ? <p className="mt-2 text-xs font-semibold text-muted-foreground">{summary}</p> : null}
        {fromChecklist ? <p className="mt-0.5 text-xs text-muted-foreground">{fromChecklist}</p> : null}
      </div>
      {canAdd ? (
        <div className="flex flex-wrap gap-2">
          {items.length ? <Button type="button" variant="outline" size="sm" onClick={onPickChecklist}>Add from a checklist</Button> : null}
          <Button type="button" variant="outline" size="sm" onClick={onAsk}>Ask for a file</Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Files we're waiting on: what PMCM asked the client, suppliers or coordinators to send, who sends each and when it
 * is due. A sent file opens in Library, where PMCM approves or rejects it.
 */
export function FileRequirementsMatrixPanel({ eventId, eventType, suppliers = [], onOpenFile }: {
  eventId?: string;
  /** The event's kind, so its own checklist is offered first. */
  eventType?: string | null;
  suppliers?: Supplier[];
  /** Opens a sent file in Library, where PMCM reviews it. */
  onOpenFile?: (objectId: string) => void;
}) {
  const { matrix, status, error, reload } = useFileRequirementsMatrixViewModel(eventId);
  const editor = useFileRequirementEditorViewModel(eventId, reload);
  const items = sortFileRequirementItems(requestedFiles(matrix?.items ?? []));
  const editable = status === "success" && Boolean(eventId);
  const [pickingChecklist, setPickingChecklist] = useState(false);
  const busyForm = editor.target !== null || pickingChecklist;

  function body() {
    if (status === "error") {
      return (
        <div className="px-6 py-6">
          <Empty className="border-0 p-6">
            <EmptyHeader>
              <EmptyMedia variant="icon"><FileCheck2 /></EmptyMedia>
              <EmptyTitle>Unable to load the requested files</EmptyTitle>
              <EmptyDescription>{error ?? "Try again after selecting an event."}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      );
    }
    if (status === "loading" || status === "idle") return <LoadingState label="Loading requested files…" className="px-6 py-6" />;
    if (items.length === 0) {
      return editable && eventId && editor.target === null ? (
        <div className="grid gap-3 px-6 py-5">
          <div>
            <p className="text-sm font-semibold text-foreground">No files requested yet</p>
            <p className="text-xs text-muted-foreground">Start from a checklist, or ask for one file.</p>
          </div>
          <ChecklistPicker eventId={eventId} eventType={eventType} onApplied={() => void reload()} />
        </div>
      ) : null;
    }
    return (
      <div className="divide-y divide-border">
        {items.map((item) => <FileRequestRow key={item.key} item={item} editable={editable} editor={editor} suppliers={suppliers} onOpenFile={onOpenFile} />)}
      </div>
    );
  }

  return (
    <section className="rounded-lg border border-border bg-card">
      <PanelHeader items={items} canAdd={editable && !busyForm} onPickChecklist={() => setPickingChecklist(true)} onAsk={editor.startCreate} />
      {pickingChecklist && eventId ? (
        <div className="border-b border-border px-6 py-4">
          <ChecklistPicker eventId={eventId} eventType={eventType} onClose={() => setPickingChecklist(false)} onApplied={() => { setPickingChecklist(false); void reload(); }} />
        </div>
      ) : null}
      {editor.target?.mode === "create" ? (
        <div className="px-6 py-4">
          <FileRequirementEditorForm mode="create" suppliers={suppliers} busy={editor.busy} error={editor.saveError} onSave={editor.save} onCancel={editor.cancel} />
        </div>
      ) : null}
      {body()}
    </section>
  );
}

/** The sent files on a request: one to review, or open, per sender. */
function SentFiles({ item, onOpenFile }: { item: PrismFileRequirementItem; onOpenFile?: (objectId: string) => void }) {
  const uploads = fileRequestUploads(item);
  if (!uploads.length || !onOpenFile) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {uploads.map((upload) => (
        <Button key={upload.objectId} type="button" size="sm" variant={upload.toReview ? "default" : "outline"} onClick={() => onOpenFile(upload.objectId)}>
          {upload.toReview ? "Review" : "Open"}{upload.label ? ` ${upload.label}'s file` : " file"}
        </Button>
      ))}
    </div>
  );
}

/** Who sends it and when, what to send, how far suppliers are, a rejection reason, who sees it and PMCM's note. */
function FileRequestDetails({ item }: { item: PrismFileRequirementItem }) {
  const progress = supplierProgress(item);
  const audience = fileRequestAudience(item);
  return (
    <>
      <p className="text-sm font-semibold text-foreground">{item.label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {[fileRequestOwner(item), fileRequestDue(item), item.required ? null : "optional"].filter(Boolean).join(" · ")}
        {item.overdue ? <span className="font-semibold text-destructive"> · Overdue</span> : null}
      </p>
      {item.instructions ? <p className="mt-0.5 text-xs text-foreground">What to send: {item.instructions}</p> : null}
      {progress ? <p className="mt-0.5 text-xs text-muted-foreground">{progress}</p> : null}
      {item.reviewReason ? <p className="mt-0.5 text-xs text-muted-foreground">You rejected the last file: {item.reviewReason}</p> : null}
      {audience ? <p className="mt-0.5 text-2xs text-muted-foreground">{audience}</p> : null}
      {item.notes ? <p className="mt-0.5 text-2xs text-muted-foreground">Your note: {item.notes}</p> : null}
    </>
  );
}

/** Remind the sender while the file is still awaited, and edit the request. */
function FileRequestActions({ item, editor }: { item: PrismFileRequirementItem; editor: FileRequirementEditor }) {
  return (
    <>
      {fileRequestAwaited(item) ? (
        <Button type="button" variant="outline" size="sm" disabled={editor.reminding !== null} onClick={() => void editor.remind(item.key)}>
          <BellRing className="size-3.5" />{editor.reminding === item.key ? "Reminding…" : "Remind"}
        </Button>
      ) : null}
      <Button type="button" variant="outline" size="sm" onClick={() => editor.startEdit(item)}>Edit</Button>
    </>
  );
}

function FileRequestRow({ item, editable, editor, suppliers, onOpenFile }: {
  item: PrismFileRequirementItem;
  editable: boolean;
  editor: FileRequirementEditor;
  suppliers: Supplier[];
  onOpenFile?: (objectId: string) => void;
}) {
  const editing = editor.target?.mode === "edit" && editor.target.item.key === item.key;
  return (
    <div className="px-6 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <FileRequestDetails item={item} />
          <SentFiles item={item} onOpenFile={onOpenFile} />
        </div>
        <div className="flex items-center gap-2">
          <RequestStatus item={item} />
          {editable && !editing ? <FileRequestActions item={item} editor={editor} /> : null}
        </div>
      </div>
      {editing ? (
        <div className="mt-3">
          <FileRequirementEditorForm mode="edit" item={item} suppliers={suppliers} busy={editor.busy} error={editor.saveError} onSave={editor.save} onCancel={editor.cancel} onRemove={() => void editor.remove(item.key)} />
        </div>
      ) : null}
    </div>
  );
}
