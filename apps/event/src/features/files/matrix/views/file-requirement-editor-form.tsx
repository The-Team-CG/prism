"use client";

import { useState, type FormEvent } from "react";
import type { PrismFileRequirementItem } from "@prism/types";
import { DatePicker } from "@prism/ui/components/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import {
  draftFromFileRequirementItem,
  emptyFileRequirementDraft,
  FILE_REQUIREMENT_ROLE_OPTIONS,
  type FileRequirementDraft,
} from "../model/file-requirements-matrix-rules";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";
import { Checkbox } from "@prism/ui/components/checkbox";

const FIELD_CLASS = "mt-1 block w-full rounded-md border border-border bg-background px-3 py-2 text-sm";

function saveLabel(mode: "create" | "edit", busy: boolean) {
  if (busy) return "Saving…";
  return mode === "create" ? "Ask for this file" : "Save";
}

type SupplierOption = { supplierId: string; supplierName: string };

function AssignedSuppliersField({
  draft,
  suppliers,
  update,
}: {
  draft: FileRequirementDraft;
  suppliers: SupplierOption[];
  update: <K extends keyof FileRequirementDraft>(field: K, value: FileRequirementDraft[K]) => void;
}) {
  const targetIds = draft.targetSupplierIds ?? [];
  const noLongerListed = targetIds.filter((id) => !suppliers.some((supplier) => supplier.supplierId === id));
  return (
    <fieldset className="text-sm md:col-span-2">
      <legend>Assigned suppliers</legend>
      <label className="mt-1 flex items-center gap-2">
        <Checkbox checked={Boolean(draft.targetSpecific)} onCheckedChange={(checked) => update("targetSpecific", checked === true)} />
        Choose specific suppliers
      </label>
      {draft.targetSpecific ? (
        <div className="mt-2 flex flex-wrap gap-4">
          {suppliers.map((supplier) => (
            <label key={supplier.supplierId} className="flex items-center gap-2">
              <Checkbox
                checked={targetIds.includes(supplier.supplierId)}
                onCheckedChange={(checked) => {
                  update("targetSupplierIds", checked === true ? [...targetIds, supplier.supplierId] : targetIds.filter((id) => id !== supplier.supplierId));
                }}
              />
              {supplier.supplierName}
            </label>
          ))}
          {noLongerListed.map((id) => (
            <label key={id} className="flex items-center gap-2">
              <Checkbox checked onCheckedChange={() => update("targetSupplierIds", targetIds.filter((target) => target !== id))} />
              Previously assigned supplier ({id}); no longer selected
            </label>
          ))}
          {suppliers.length === 0 ? <span>Select a supplier for the event first.</span> : null}
          {targetIds.length === 0 ? <span className="text-destructive">Choose at least one supplier.</span> : null}
        </div>
      ) : <p className="mt-1 text-muted-foreground">Applies to all selected suppliers, including future selections.</p>}
    </fieldset>
  );
}

function RemoveRequest({ busy, onRemove }: { busy: boolean; onRemove: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} disabled={busy} className="ml-auto rounded-md px-3 py-2 text-sm font-semibold text-destructive hover:bg-destructive/10">
        Remove request
      </button>
    );
  }
  return (
    <span className="ml-auto flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Remove this request? Files already sent stay in Library.</span>
      <button type="button" onClick={onRemove} disabled={busy} className="rounded-md bg-destructive px-3 py-2 text-sm font-semibold text-white">Remove</button>
      <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Keep it</button>
    </span>
  );
}

export function FileRequirementEditorForm({
  mode,
  item,
  busy,
  error,
  onSave,
  onCancel,
  onRemove,
  suppliers,
}: {
  mode: "create" | "edit";
  item?: PrismFileRequirementItem;
  busy: boolean;
  error: string | null;
  onSave: (draft: FileRequirementDraft) => void;
  onCancel: () => void;
  onRemove?: () => void;
  suppliers: Array<{ supplierId: string; supplierName: string }>;
}) {
  const [draft, setDraft] = useState<FileRequirementDraft>(() => (item ? draftFromFileRequirementItem(item) : emptyFileRequirementDraft()));
  const isCustomEdit = mode === "edit" && item?.origin === "custom";
  const canEditLabel = mode === "create" || isCustomEdit;

  function update<K extends keyof FileRequirementDraft>(field: K, value: FileRequirementDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function toggleRole(role: string, checked: boolean) {
    const next = checked ? [...draft.visibleToRoles, role] : draft.visibleToRoles.filter((candidate) => candidate !== role);
    update("visibleToRoles", next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.ownerRole === "supplier" && draft.targetSpecific && !draft.targetSupplierIds?.length) return;
    const visibleToRoles = [...new Set([...draft.visibleToRoles, draft.ownerRole, "pmcm-admin"])];
    onSave({ ...draft, visibleToRoles });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-md border border-border bg-background p-4 md:grid-cols-2">
      {canEditLabel ? (
        <label className="text-sm">
          <span>File<RequirementMark requirement="required" /></span>
          <input required maxLength={120} value={draft.label} onChange={(event) => update("label", event.target.value)} className={FIELD_CLASS} placeholder="Venue permit" />
        </label>
      ) : null}
      <div className="text-sm">
        <span id="file-requirement-owner">Who sends it</span>
        <Select value={draft.ownerRole} onValueChange={(next) => update("ownerRole", next)}>
          <SelectTrigger aria-labelledby="file-requirement-owner" className="mt-1 h-10 w-full min-w-0 bg-background px-3 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILE_REQUIREMENT_ROLE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_7rem] items-end gap-2 text-sm">
        <div>
          <label className="text-sm" htmlFor="file-requirement-due-date">Due date<RequirementMark requirement="optional" /></label>
          <DatePicker id="file-requirement-due-date" value={draft.dueOffsetDays ? "" : draft.dueDate} onValueChange={(value) => setDraft((current) => ({ ...current, dueDate: value, dueOffsetDays: "" }))} aria-label="Due date" className={FIELD_CLASS} />
        </div>
        <span className="pb-2 text-xs text-muted-foreground">or</span>
        <label className="text-sm">
          <span>Days before the event<RequirementMark requirement="optional" /></span>
          <input type="number" min={0} max={3650} inputMode="numeric" value={draft.dueOffsetDays} onChange={(event) => update("dueOffsetDays", event.target.value)} className={FIELD_CLASS} />
        </label>
      </div>
      {canEditLabel ? (
        <label className="text-sm md:col-span-2">
          <span>What to send (the sender sees this)<RequirementMark requirement="optional" /></span>
          <input maxLength={1000} value={draft.instructions} onChange={(event) => update("instructions", event.target.value)} className={FIELD_CLASS} placeholder="For example: signed by the venue manager, as a PDF" />
        </label>
      ) : null}
      <fieldset className="text-sm md:col-span-2">
        <legend>Who can see it</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {FILE_REQUIREMENT_ROLE_OPTIONS.map((option) => (
            <label key={option.value} className="flex items-center gap-2">
              <Checkbox
                checked={option.value === "pmcm-admin" || draft.visibleToRoles.includes(option.value)}
                disabled={option.value === "pmcm-admin"}
                onCheckedChange={(checked) => toggleRole(option.value, checked === true)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={draft.required} onCheckedChange={(checked) => update("required", checked === true)} />
        Required (the sender is reminded until it arrives)
      </label>
      {draft.ownerRole === "supplier" && canEditLabel ? <AssignedSuppliersField draft={draft} suppliers={suppliers} update={update} /> : null}
      <label className="text-sm md:col-span-2">
        <span>Note for PMCM only (never shown to clients or suppliers)<RequirementMark requirement="optional" /></span>
        <textarea rows={2} maxLength={1000} value={draft.notes} onChange={(event) => update("notes", event.target.value)} className={FIELD_CLASS} />
      </label>
      <InlineError message={error} className="md:col-span-2" />
      <div className="flex gap-2 md:col-span-2">
        <button type="submit" disabled={busy} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
          {saveLabel(mode, busy)}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">
          Cancel
        </button>
        {onRemove ? <RemoveRequest busy={busy} onRemove={onRemove} /> : null}
      </div>
    </form>
  );
}
