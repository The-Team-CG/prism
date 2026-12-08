"use client";

import { FileCheck2, Plus, Trash2 } from "lucide-react";
import type { FileRequirementRole } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@prism/ui/components/card";
import { cx } from "@/features/pmcm-kit";
import { CHECKLIST_SENDERS, type ChecklistRowDraft } from "../model/file-checklist-rules";
import { useFileChecklistsSettingsViewModel, type FileChecklistsSettingsViewModel } from "../view-models/use-file-checklists-settings-view-model";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";
import { Checkbox } from "@prism/ui/components/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";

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
        <span>File<RequirementMark requirement="required" /></span>
        <input value={row.label} maxLength={120} onChange={(event) => vm.change(index, { label: event.target.value })} placeholder="Venue permit" className={FIELD} />
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        <span>Who sends it<RequirementMark requirement="required" /></span>
        <Select value={row.ownerRole} onValueChange={(value) => vm.change(index, { ownerRole: value as FileRequirementRole })}>
          <SelectTrigger className="mt-1 h-9 min-w-0 bg-background"><SelectValue /></SelectTrigger>
          <SelectContent>
            {CHECKLIST_SENDERS.map((sender) => <SelectItem key={sender.value} value={sender.value}>{sender.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        <span>Days before the event<RequirementMark requirement="required" /></span>
        <input type="number" min={0} max={3650} inputMode="numeric" value={row.dueOffsetDays} onChange={(event) => vm.change(index, { dueOffsetDays: event.target.value })} placeholder="No due date" className={FIELD} />
      </label>
      <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${name}`} onClick={() => vm.remove(index)}>
        <Trash2 className="size-4" />
      </Button>
      <label className="text-xs font-medium text-muted-foreground sm:col-span-3">
        <span>What to send (the sender sees this)<RequirementMark requirement="optional" /></span>
        <input value={row.instructions} maxLength={1000} onChange={(event) => vm.change(index, { instructions: event.target.value })} placeholder="For example: signed by the venue manager, as a PDF" className={FIELD} />
      </label>
      <label className="flex items-center gap-2 text-xs text-foreground sm:pb-2">
        <Checkbox checked={row.required} onCheckedChange={(checked) => vm.change(index, { required: checked === true })} />
        Required
      </label>
    </li>
  );
}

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
        <InlineError message={vm.loadError} className="md:col-span-2" />
        {vm.loading ? <LoadingState label="Loading checklists…" shape="list" rows={3} className="md:col-span-2" /> : (
          <>
            <KindList vm={vm} />
            <section aria-labelledby="file-checklist-editor" className="min-w-0">
              <h3 id="file-checklist-editor" className="text-sm font-semibold text-foreground">{vm.selectedLabel} checklist</h3>
              <ul className="divide-y divide-border">
                {vm.rows.map((row, index) => <ChecklistRow key={index} row={row} index={index} vm={vm} />)}
              </ul>
              <InlineError message={vm.error} className="mt-2" />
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
