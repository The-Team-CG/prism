"use client";

import { ListChecks } from "lucide-react";
import { useState } from "react";
import type { PlanItemStatus, PrismEventPlanItem } from "@prism/types";
import { PLAN_ITEM_STATUSES } from "@prism/types";
import { DatePicker } from "@prism/ui/components/date-picker";
import { FormDialog } from "@prism/ui/overlay";
import { Input } from "@prism/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { PLAN_STATUS_LABELS } from "../model/plan-rules";
import { draftFromTask, type TaskDraft } from "../use-cases/plan-commands";
import type { EventPlanViewModel } from "../view-models/use-event-plan-view-model";
import { RequirementMark } from "@prism/ui/components/field";

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-semibold text-foreground">{label}{children}</label>;
}

function EditForm({ vm, item }: { vm: EventPlanViewModel; item: PrismEventPlanItem }) {
  const [draft, setDraft] = useState<TaskDraft>(() => draftFromTask(item));
  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  return (
    <FormDialog icon={ListChecks}
      open
      onOpenChange={(open) => { if (!open) vm.closeDialog(); }}
      title="Edit task"
      description={`${item.templateName}, version ${item.templateVersion}`}
      submitLabel="Save task"
      busyLabel="Saving…"
      busy={vm.busy}
      error={vm.error}
      onSubmit={(event) => { event.preventDefault(); void vm.saveTask(item, draft); }}
      footerHint="Edited tasks aren't rewritten when the template is applied again."
    >
      <Labelled label="Title"><Input value={draft.title} onChange={(event) => set("title", event.target.value)} /></Labelled>
      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label="Owner role"><Input value={draft.ownerRole} onChange={(event) => set("ownerRole", event.target.value)} /></Labelled>
        <Labelled label="Person doing it"><Input value={draft.ownerName} onChange={(event) => set("ownerName", event.target.value)} placeholder="Optional" /></Labelled>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold text-foreground">
          <span>Due<RequirementMark requirement="optional" /></span>
          <span className="font-normal"><DatePicker value={draft.dueDate} onValueChange={(value) => set("dueDate", value)} aria-label="Due" className="h-10" /></span>
        </label>
        <div className="grid gap-1.5 text-sm font-semibold text-foreground">
          <span id="plan-status-label">Status</span>
          <Select value={draft.status} onValueChange={(next) => set("status", next as PlanItemStatus)}>
            <SelectTrigger aria-labelledby="plan-status-label" className="h-10 w-full rounded-lg text-sm font-normal"><SelectValue /></SelectTrigger>
            <SelectContent>{PLAN_ITEM_STATUSES.map((status) => <SelectItem key={status} value={status}>{PLAN_STATUS_LABELS[status]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <Labelled label="Notes"><Input value={draft.notes} onChange={(event) => set("notes", event.target.value)} /></Labelled>
    </FormDialog>
  );
}

export function EditTaskDialog({ vm }: { vm: EventPlanViewModel }) {
  return vm.dialog?.kind === "edit" && vm.editing ? <EditForm key={vm.editing.id} vm={vm} item={vm.editing} /> : null;
}
