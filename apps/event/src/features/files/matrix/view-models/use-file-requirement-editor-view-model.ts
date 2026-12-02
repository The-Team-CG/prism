"use client";

import { useState } from "react";
import type { PrismFileRequirementItem } from "@prism/types";
import { toast } from "@prism/ui/components/sonner";
import { createFileRequirement, remindAboutFileRequest, removeFileRequest, updateFileRequirement } from "../use-cases/update-file-requirement";
import type { FileRequirementDraft } from "../model/file-requirements-matrix-rules";

export type FileRequirementEditTarget = { mode: "create" } | { mode: "edit"; item: PrismFileRequirementItem };

function describeSaveError(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  return "Unable to save the file requirement.";
}

/** PMCM edit state for the matrix panel. `onSaved` reloads the matrix so derived status stays authoritative. */
export function useFileRequirementEditorViewModel(eventId: string | undefined, onSaved: () => Promise<void> | void) {
  const [target, setTarget] = useState<FileRequirementEditTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function startCreate() {
    setSaveError(null);
    setTarget({ mode: "create" });
  }

  function startEdit(item: PrismFileRequirementItem) {
    setSaveError(null);
    setTarget({ mode: "edit", item });
  }

  function cancel() {
    setSaveError(null);
    setTarget(null);
  }

  async function save(draft: FileRequirementDraft) {
    if (!eventId || !target) return;
    setBusy(true);
    setSaveError(null);
    try {
      if (target.mode === "create") await createFileRequirement(eventId, draft);
      else await updateFileRequirement(eventId, target.item, draft);
      setTarget(null);
      await onSaved();
    } catch (error) {
      setSaveError(describeSaveError(error));
    } finally {
      setBusy(false);
    }
  }

  /** Takes the request back; the files already sent stay in Library. */
  async function remove(key: string) {
    if (!eventId) return;
    setBusy(true);
    setSaveError(null);
    try {
      await removeFileRequest(eventId, key);
      setTarget(null);
      toast.success("Request removed. Files already sent stay in Library.");
      await onSaved();
    } catch (error) {
      setSaveError(describeSaveError(error));
    } finally {
      setBusy(false);
    }
  }

  const [reminding, setReminding] = useState<string | null>(null);

  /** Reminds whoever has not sent the file; the API sends each of them at most one reminder a day. */
  async function remind(key: string) {
    if (!eventId || reminding) return;
    setReminding(key);
    try {
      const result = await remindAboutFileRequest(eventId, key);
      if (result.reminded.length) toast.success(`Reminded ${result.reminded.join(", ")}.`);
      else toast.info("Everyone has sent this file.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The reminder could not be sent.");
    } finally {
      setReminding(null);
    }
  }

  return {
    target,
    busy,
    saveError,
    reminding,
    startCreate,
    startEdit,
    cancel,
    save,
    remove,
    remind,
  };
}
