"use client";

import { FileCheck2, Plus, Trash2 } from "lucide-react";
import type { FileRequirementRole } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@prism/ui/components/card";
import { cx } from "@/features/pmcm-kit";
import { CHECKLIST_SENDERS, type ChecklistRowDraft } from "../model/file-checklist-rules";
import { useFileChecklistsSettingsViewModel, type FileChecklistsSettingsViewModel } from "../view-models/use-file-checklists-settings-view-model";

const FIELD = "mt-1 block w-full min-w-0 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm";

function KindList({ vm }: { vm: FileChecklistsSettingsViewModel }) {
  return (
    <nav aria-label="Kinds of event" className="flex flex-col gap-1">
      {vm.kinds.map((kind) => (
        <button
          key={kind.eventType}
          type="button"
          aria-current={vm.selected === kind.eventType ? "true" : undefined}
          onClick={() => vm.choose(kind.eventType)}
          className={cx(
            "flex items-baseline justify-between gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors",
            vm.selected === kind.eventType ? "bg-primary/10 font-semibold text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <span className="truncate">{kind.label}</span>
          <span className="shrink-0 text-xs tabular-nums">{kind.count ? `${kind.count} file${kind.count === 1 ? "" : "s"}` : "None"}</span>
        </button>
      ))}
    </nav>
  );
}

function ChecklistRow({ row, index, vm }: { row: ChecklistRowDraft; index: number; vm: FileChecklistsSettingsViewModel }) {
  const name = row.label.trim() || `file ${index + 1}`;
  return (
    <li className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8rem_auto] sm:items-end">
      <label className="text-xs font-medium text-muted-foreground">
        File
        <input value={row.label} maxLength={120} onChange={(event) => vm.change(index, { label: event.target.value })} placeholder="Venue permit" className={FIELD} />
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        Who sends it
        <select value={row.ownerRole} onChange={(event) => vm.change(index, { ownerRole: event.target.value as FileRequirementRole })} className={FIELD}>
          {CHECKLIST_SENDERS.map((sender) => <option key={sender.value} value={sender.value}>{sender.label}</option>)}
        </select>
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        Days before the event
        <input type="number" min={0} max={3650} inputMode="numeric" value={row.dueOffsetDays} onChange={(event) => vm.change(index, { dueOffsetDays: event.target.value })} placeholder="No due date" className={FIELD} />
      </label>
      <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${name}`} onClick={() => vm.remove(index)}>
        <Trash2 className="size-4" />
      </Button>
      <label className="text-xs font-medium text-muted-foreground sm:col-span-3">
        What to send (the sender sees this)
        <input value={row.instructions} maxLength={1000} onChange={(event) => vm.change(index, { instructions: event.target.value })} placeholder="For example: signed by the venue manager, as a PDF" className={FIELD} />
      </label>
      <label className="flex items-center gap-2 text-xs text-foreground sm:pb-2">
        <input type="checkbox" checked={row.required} onChange={(event) => vm.change(index, { required: event.target.checked })} />
        Required
      </label>
    </li>
  );
}

/**
 * Settings → Templates → File checklists: the files PMCM asks for on every event of one kind. A new event starts with
 * its kind's checklist; an existing event can add one from its Files tab.
 */
export function FileChecklistsSettings() {
  const vm = useFileChecklistsSettingsViewModel();
  return (
    <Card id="file-checklists" aria-labelledby="file-checklists-title" className="scroll-mt-6 gap-0 py-0">
      <CardHeader className="border-b border-border px-5 py-4">
        <div className="flex items-start gap-2">
          <FileCheck2 aria-hidden className="mt-0.5 size-4 text-primary" />
          <div>
            <CardTitle id="file-checklists-title" className="text-base">File checklists</CardTitle>
            <CardDescription>
              The files to ask for on every event of one kind. A new event starts with its kind&apos;s checklist, and everyone who
              has to send a file is told. Changes apply to events created from now on.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-5 px-5 py-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        {vm.loadError ? <p role="alert" className="text-sm text-destructive md:col-span-2">{vm.loadError}</p> : null}
        {vm.loading ? <p role="status" className="text-sm text-muted-foreground md:col-span-2">Loading checklists…</p> : (
          <>
            <KindList vm={vm} />
            <section aria-labelledby="file-checklist-editor" className="min-w-0">
              <h3 id="file-checklist-editor" className="text-sm font-semibold text-foreground">{vm.selectedLabel} checklist</h3>
              <ul className="divide-y divide-border">
                {vm.rows.map((row, index) => <ChecklistRow key={index} row={row} index={index} vm={vm} />)}
              </ul>
              {vm.error ? <p role="alert" className="mt-2 text-sm text-destructive">{vm.error}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={vm.add}><Plus className="size-4" />Add a file</Button>
                <Button type="button" size="sm" disabled={vm.busy || !vm.dirty} onClick={() => void vm.save()}>{vm.busy ? "Saving…" : "Save checklist"}</Button>
              </div>
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}
