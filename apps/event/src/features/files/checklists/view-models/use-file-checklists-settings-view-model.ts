"use client";

import { useEffect, useMemo, useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { parseContract, upsertFileRequirementTemplateSchema } from "@prism/types";
import { toast } from "@prism/ui/components/sonner";
import { fileChecklists, fileChecklistsRepository } from "../data/file-checklists-repository";
import { checklistInput, checklistKinds, checklistLabel, checklistRows, emptyChecklistRow, type ChecklistRowDraft } from "../model/file-checklist-rules";

/** PMCM's file checklists: pick a kind of event, edit its files, save. */
export function useFileChecklistsSettingsViewModel() {
  const templates = useResource(fileChecklists, "signed-in");
  const invalidate = useInvalidate();
  const kinds = useMemo(() => checklistKinds(templates.data ?? []), [templates.data]);
  const [eventType, setEventType] = useState<string | null>(null);
  const [rows, setRows] = useState<ChecklistRowDraft[]>([emptyChecklistRow()]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selected = eventType ?? kinds[0]?.eventType ?? null;

  // The editor starts from the saved checklist whenever PMCM opens a kind, until they change something.
  useEffect(() => {
    if (!selected || dirty) return;
    setRows(checklistRows(templates.data?.find((template) => template.eventType === selected)));
  }, [selected, templates.data, dirty]);

  function choose(next: string) {
    if (dirty && !window.confirm("Leave this checklist without saving your changes?")) return;
    setDirty(false);
    setError(null);
    setEventType(next);
  }

  function change(index: number, patch: Partial<ChecklistRowDraft>) {
    setDirty(true);
    setRows((current) => current.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  }

  function add() {
    setDirty(true);
    setRows((current) => [...current, emptyChecklistRow()]);
  }

  function remove(index: number) {
    setDirty(true);
    setRows((current) => (current.length === 1 ? [emptyChecklistRow()] : current.filter((_, at) => at !== index)));
  }

  async function save() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const input = parseContract(upsertFileRequirementTemplateSchema, checklistInput(selected, rows), "File checklist");
      const saved = await fileChecklistsRepository.save(input);
      setDirty(false);
      await invalidate(fileChecklists, "signed-in");
      toast.success(`Saved the ${checklistLabel(saved.eventType)} checklist: ${saved.requirements.length} file${saved.requirements.length === 1 ? "" : "s"}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The checklist could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return {
    loading: templates.status === "pending",
    loadError: templates.error?.message ?? null,
    kinds,
    selected,
    selectedLabel: selected ? checklistLabel(selected) : "",
    rows,
    dirty,
    busy,
    error,
    choose,
    change,
    add,
    remove,
    save,
  };
}

export type FileChecklistsSettingsViewModel = ReturnType<typeof useFileChecklistsSettingsViewModel>;
