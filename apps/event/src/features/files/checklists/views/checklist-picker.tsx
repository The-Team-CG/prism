"use client";

import { useState } from "react";
import Link from "next/link";
import { useResource } from "@prism/portal-query";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { toast } from "@prism/ui/components/sonner";
import { fileChecklists, fileChecklistsRepository } from "../data/file-checklists-repository";
import { checklistEventType, checklistItemSummary, checklistLabel } from "../model/file-checklist-rules";
import { errorText } from "@prism/ui/error-text";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";

const SETTINGS_HREF = "/dashboard/settings?tab=templates#file-checklists";

export function ChecklistPicker({ eventId, eventType, onApplied, onClose }: { eventId: string; eventType?: string | null; onApplied: () => void; onClose?: () => void }) {
  const templates = useResource(fileChecklists, "signed-in");
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const available = (templates.data ?? []).filter((template) => template.requirements.length > 0);
  const own = checklistEventType(eventType ?? "");
  const current = picked ?? (available.some((template) => template.eventType === own) ? own : available[0]?.eventType ?? null);
  const checklist = available.find((template) => template.eventType === current);

  async function apply() {
    if (!checklist) return;
    setBusy(true);
    setError(null);
    try {
      const result = await fileChecklistsRepository.apply(eventId, { eventType: checklist.eventType });
      const added = result.createdKeys.length;
      toast.success(added
        ? `Asked for ${added} file${added === 1 ? "" : "s"} from the ${checklistLabel(checklist.eventType)} checklist${result.skippedExistingCount ? `; ${result.skippedExistingCount} were already asked for` : ""}.`
        : "Every file on that checklist is already asked for.");
      onApplied();
    } catch (caught) {
      setError(errorText(caught, "The checklist could not be added."));
    } finally {
      setBusy(false);
    }
  }

  if (templates.status === "pending") return <LoadingState label="Loading checklists…" shape="list" rows={2} />;
  if (!available.length) {
    return (
      <p className="text-sm text-muted-foreground">
        There are no file checklists yet. <Link href={SETTINGS_HREF} className="font-semibold text-primary hover:underline">Make one in Settings</Link> to ask for the same files on every event of a kind.
      </p>
    );
  }
  return (
    <div className="grid gap-3">
      <label className="grid max-w-sm gap-1 text-xs font-medium text-muted-foreground">
        <span>Checklist<RequirementMark requirement="required" /></span>
        <Select value={current ?? ""} onValueChange={setPicked}>
          <SelectTrigger className="h-9 bg-background text-foreground"><SelectValue /></SelectTrigger>
          <SelectContent>
            {available.map((template) => <SelectItem key={template.eventType} value={template.eventType}>{checklistLabel(template.eventType)}{template.eventType === own ? " (this kind of event)" : ""}</SelectItem>)}
          </SelectContent>
        </Select>
      </label>
      {checklist ? (
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-foreground">
          {checklist.requirements.map((item) => <li key={item.key}>{checklistItemSummary(item)}</li>)}
        </ul>
      ) : null}
      <InlineError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy || !checklist} onClick={() => void apply()}>
          {busy ? "Adding…" : `Ask for ${checklist?.requirements.length ?? 0} file${checklist?.requirements.length === 1 ? "" : "s"}`}
        </Button>
        {onClose ? <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button> : null}
      </div>
    </div>
  );
}
