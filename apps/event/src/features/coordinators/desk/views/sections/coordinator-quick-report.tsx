"use client";

import { useEffect, useState } from "react";
import { Ellipsis, MapPin, TriangleAlert, Truck, UserRound, Zap, type LucideIcon } from "lucide-react";
import { FormDialog } from "@prism/ui/overlay";
import { cn } from "@/app/components/ui/utils";
import { coordinatorIssueFormCopy } from "../../model/coordinator-view-copy";
import { QUICK_ISSUE_TYPES, quickIssueTitle, type QuickIssueType } from "../../model/coordinator-shift";
import { CoordinatorIssueFormFields, type CoordinatorIssueFormModel } from "./coordinator-role-sections";
import { FIELD_AREA } from "./coordinator-view-primitives";

const TYPE_ICON: Record<QuickIssueType, LucideIcon> = {
  Supplier: Truck,
  Guest: UserRound,
  Equipment: Zap,
  "Venue or safety": MapPin,
  Other: Ellipsis,
};

const SEVERITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
] as const;

const CHIP = "min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary focus-visible:ring-2 focus-visible:ring-ring";

function ChipGroup<T extends string>({ label, options, value, onChange, className }: {
  label: string;
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={cn(CHIP, option.icon && "flex items-center gap-2")}>
          {option.icon ? <option.icon className="size-4 shrink-0" aria-hidden /> : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}

function quickSubmitLabel(detailed: boolean, busy: boolean, type: QuickIssueType | null): string {
  if (detailed) return coordinatorIssueFormCopy(busy).submitLabel;
  if (busy) return "Sending…";
  return type ? "Send to PMCM" : "Pick what kind first";
}

/** UAT 10.2: check the open issues before reporting the same thing twice. */
function AlreadyLogged({ logged, onViewIssues }: { logged: number; onViewIssues: () => void }) {
  if (!logged) return null;
  return (
    <button type="button" onClick={onViewIssues} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg bg-muted px-3 text-left text-sm focus-visible:ring-2 focus-visible:ring-primary">
      <span className="font-medium text-foreground">Already logged? Check the open issues</span>
      <span className="text-muted-foreground">{logged} open ›</span>
    </button>
  );
}

/**
 * Reporting an issue in a few taps, as one Form: what kind, where, an optional note, send. Severity starts at High
 * because that is what most on-site reports are. "More details" swaps in the full fields with what was chosen so far.
 */
export function CoordinatorQuickReport({ issueForm, areas, eventName, open, onOpenChange, onDone, logged, onViewIssues }: {
  issueForm: CoordinatorIssueFormModel;
  areas: string[];
  eventName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  /** How many issues are open on the event already. */
  logged: number;
  /** UAT 10.2: opens the issues already logged, so a coordinator checks before reporting the same thing twice. */
  onViewIssues: () => void;
}) {
  const [type, setType] = useState<QuickIssueType | null>(null);
  const [area, setArea] = useState("");
  const [note, setNote] = useState("");
  const [severity, setSeverity] = useState("high");
  const [detailed, setDetailed] = useState(false);
  // Each report starts fresh.
  useEffect(() => {
    if (!open) return;
    setType(null);
    setArea("");
    setNote("");
    setSeverity("high");
    setDetailed(false);
  }, [open]);

  function openDetails() {
    if (type) issueForm.setTitle(quickIssueTitle(type, note, area));
    issueForm.setAffectedArea(area);
    issueForm.setDescription(note);
    issueForm.setSeverity(severity);
    setDetailed(true);
  }

  async function send() {
    const sent = detailed
      ? await issueForm.submit()
      : type ? await issueForm.submit({ title: quickIssueTitle(type, note, area), severity, affectedArea: area, description: note.trim() }) : false;
    if (sent) onDone();
  }

  const submitLabel = quickSubmitLabel(detailed, issueForm.busy, type);
  return (
    <FormDialog icon={TriangleAlert} iconTone="warning"
      open={open}
      onOpenChange={onOpenChange}
      title="Report an issue"
      description={eventName ? `${eventName}. PMCM sees it as soon as you send it.` : "PMCM sees it as soon as you send it."}
      submitLabel={submitLabel}
      success={{ title: "Reported to PMCM", description: "They see it now and reply in Issues." }}
      busy={issueForm.busy}
      canSubmit={detailed ? Boolean(issueForm.title.trim()) : Boolean(type)}
      error={issueForm.error}
      dirty={Boolean(type || note.trim())}
      onSubmit={(event) => { event.preventDefault(); void send(); }}
    >
      {detailed ? <CoordinatorIssueFormFields issueForm={issueForm} /> : (
        <>
          <AlreadyLogged logged={logged} onViewIssues={onViewIssues} />
          <div className="grid gap-2">
            <p className="text-sm font-medium text-foreground">What kind of problem?</p>
            <ChipGroup
              label="Kind of problem"
              options={QUICK_ISSUE_TYPES.map((value) => ({ value, label: value, icon: TYPE_ICON[value] }))}
              value={type}
              onChange={setType}
              className="grid grid-cols-2 [&>button]:justify-start"
            />
          </div>
          {areas.length ? (
            <div className="grid gap-2">
              <p className="text-sm font-medium text-foreground">Where?</p>
              <ChipGroup label="Where" options={areas.map((value) => ({ value, label: value }))} value={area || null} onChange={(next) => setArea(next === area ? "" : next)} />
            </div>
          ) : null}
          <label className="grid gap-1.5">
            <span className="text-sm font-medium text-foreground">What happened? <span className="font-normal text-muted-foreground">(optional)</span></span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} placeholder="Caterer 30 minutes late, no word yet" className={FIELD_AREA} />
          </label>
          <div className="grid gap-2">
            <p className="text-sm font-medium text-foreground">How serious?</p>
            <ChipGroup label="Severity" options={SEVERITIES} value={severity} onChange={setSeverity} />
          </div>
          <button type="button" onClick={openDetails} className="justify-self-start text-sm font-medium text-primary">More details (deadline, who handles it)</button>
        </>
      )}
    </FormDialog>
  );
}
