import { Button } from "@prism/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader } from "@prism/ui/components/empty";
import { DateTimePicker } from "@prism/ui/components/date-time-picker";
import { Input } from "@prism/ui/components/input";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { AlertTriangle, Archive, BadgeCheck, CheckCircle2, Lightbulb, ShieldCheck, XCircle } from "lucide-react";
import { useState, type ReactNode } from "react";

import type {

  PrismCloseGates,
  PrismComplianceCheck,
  PrismComplianceRule,
  PrismEvent,
  PrismEventInsight,
} from "@prism/types";
import { cx } from "@/features/pmcm-kit";
import {
  closeGateDestination,
  EVENT_DATE_CONDITION_KEY,
  eventDateRemediationLinks,
  phase4ArchiveStatus,
  phase4StatusLabel,
  phase4StatusTone,
  type CloseGateDestination,
  type ClosureTabId,
  appliesToCompliancePhase,
  openComplianceChecksByPhase,
  type CompliancePhase,
} from "../model/phase4-workspace-rules";
import { Card } from "@prism/ui/components/card";

const money = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export { money };

function Phase4Status({ value, label: text }: { value: string; label: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold", phase4StatusTone(value))}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}

/**
 * Closing an event as one list of its gates, the same on every closure tab: each gate passed or numbered, what it
 * needs, and a way to the place that clears it, with the first open gate's button filled. Archive opens when all pass.
 * It replaces four figure cards that summarised the gates without saying how to clear them.
 */
export function Phase4ClosureBoard({
  event,
  closeGates,
  currentStep,
  renderStep,
  onOpenDestination,
}: {
  event: PrismEvent;
  closeGates: PrismCloseGates | null;
  /** The closure tab on screen: a gate that points at it scrolls to it rather than repeating it inline. */
  currentStep?: ClosureTabId;
  /** Draws another closure step inside its gate, so a gate opens in place instead of switching tabs. */
  renderStep?: (tabId: ClosureTabId) => ReactNode;
  onOpenDestination: (destination: CloseGateDestination) => void;
}) {
  const archive = phase4ArchiveStatus(event.archived, closeGates?.ready);
  // Which inline gates are open; the first open gate starts open. A step mounts only while its gate is open.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const gates = closeGates?.gates ?? [];
  const passed = gates.filter((gate) => gate.passed).length;
  const firstOpen = gates.find((gate) => !gate.passed && closeGateDestination(gate.key));
  return (
    <section aria-labelledby="closure-board-title" className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="closure-board-title" className="text-lg font-semibold text-foreground">Close out this event</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {closeGates ? `${passed} of ${gates.length} gates passed · archive opens when every gate passes` : "Loading the close gates…"}
          </p>
        </div>
        <Phase4Status value={archive.toneKey} label={archive.label} />
      </div>
      {gates.length ? (
        <ol className="mt-3 divide-y divide-border">
          {gates.map((gate, index) => {
            const destination = gate.passed ? null : closeGateDestination(gate.key);
            const lead = gate === firstOpen;
            const inline = destination?.kind === "closure-tab" && destination.tabId !== currentStep && renderStep ? destination.tabId : null;
            if (destination && inline && renderStep) {
              const open = toggled[gate.key] ?? lead;
              return (
                <InlineGateRow
                  key={gate.key}
                  gate={gate}
                  index={index}
                  lead={lead}
                  open={open}
                  buttonLabel={destination.label}
                  onToggle={(next) => setToggled((current) => (current[gate.key] === next ? current : { ...current, [gate.key]: next }))}
                >
                  {open ? renderStep(inline) : null}
                </InlineGateRow>
              );
            }
            return <LinkedGateRow key={gate.key} gate={gate} index={index} lead={lead} destination={destination} onOpenDestination={onOpenDestination} />;
          })}
        </ol>
      ) : null}
    </section>
  );
}

const COMPLIANCE_PHASE_TOGGLES: Array<{ value: CompliancePhase; label: string }> = [
  { value: "planning", label: "Planning" },
  { value: "pre_event", label: "Pre-event" },
  { value: "event_day", label: "Onsite" },
  { value: "closure", label: "Post-event" },
];

export function Phase4ComplianceSection({
  phase,
  checks,
  rules,
  openChecks,
  busy,
  onPhase,
  onRunCompliance,
  onResolveCompliance,
  onOverrideCompliance,
}: {
  phase: CompliancePhase;
  checks: PrismComplianceCheck[];
  rules: PrismComplianceRule[];
  openChecks: PrismComplianceCheck[];
  busy: boolean;
  onPhase: (value: CompliancePhase) => void;
  onRunCompliance: () => void;
  onResolveCompliance: (checkId: string) => void;
  onOverrideCompliance: (checkId: string, reason: string) => void;
}) {
  // The toggle picks the phase on show: its checks, the rules that apply to it, and the phase a run evaluates.
  const phaseLabel = COMPLIANCE_PHASE_TOGGLES.find((option) => option.value === phase)?.label ?? "This phase";
  const phaseChecks = checks.filter((check) => appliesToCompliancePhase(check.phase, phase));
  const phaseRules = rules.filter((rule) => rule.active && appliesToCompliancePhase(rule.phase, phase));
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-1 size-5 text-attention" />
          <div>
            <h3 className="text-xl font-semibold">Compliance checks</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">Showing {phaseLabel} checks. Run checks evaluates the {phaseLabel} rules.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CompliancePhaseToggles phase={phase} openCounts={openComplianceChecksByPhase(checks)} onPhase={onPhase} />
          <button disabled={busy} onClick={onRunCompliance} className="h-10 rounded-md bg-ink px-3 text-sm font-semibold text-ink-foreground disabled:opacity-60">
            Run checks
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-4">
        <ComplianceCheckList
          checks={checks}
          phaseChecks={phaseChecks}
          phaseLabel={phaseLabel}
          busy={busy}
          onRunCompliance={onRunCompliance}
          onResolveCompliance={onResolveCompliance}
          onOverrideCompliance={onOverrideCompliance}
        />

        <p className="text-sm text-muted-foreground">
          {workspaceRulesLine(phaseRules.length, phaseLabel)}{" "}
          <a href="/dashboard/settings#compliance-rules" className="font-semibold text-primary hover:text-primary-strong">Manage workspace rules in Settings</a>
        </p>
      </div>
    </section>
  );
}

/** Custom workspace rules on top of PMCM's built-in checks, which the rule list does not carry. */
function workspaceRulesLine(count: number, phaseLabel: string) {
  if (count === 0) return `No workspace rules for ${phaseLabel}; PMCM's built-in checks still apply.`;
  return `${count} workspace rule${count === 1 ? "" : "s"} for ${phaseLabel}, alongside PMCM's built-in checks.`;
}

/** UAT 7.9: the phase is a row of toggle buttons, one tap each, each showing how many checks are open in it. */
function CompliancePhaseToggles({ phase, openCounts, onPhase }: { phase: CompliancePhase; openCounts: Record<CompliancePhase, number>; onPhase: (value: CompliancePhase) => void }) {
  return (
    <div role="group" aria-label="Compliance phase" className="inline-flex flex-wrap rounded-md border border-border bg-background p-0.5">
      {COMPLIANCE_PHASE_TOGGLES.map((option) => {
        const selected = phase === option.value;
        const open = openCounts[option.value];
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            aria-label={open ? `${option.label}, ${open} open` : option.label}
            onClick={() => onPhase(option.value)}
            className={cx("inline-flex h-9 items-center gap-1.5 rounded px-3 text-sm", selected ? "bg-ink font-semibold text-ink-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {option.label}
            {open ? <span aria-hidden className={cx("rounded-full px-1.5 text-xs tabular-nums", selected ? "bg-white/20" : "bg-attention-soft text-attention")}>{open}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function ComplianceCheckList({
  checks,
  phaseChecks,
  phaseLabel,
  busy,
  onRunCompliance,
  onResolveCompliance,
  onOverrideCompliance,
}: {
  checks: PrismComplianceCheck[];
  phaseChecks: PrismComplianceCheck[];
  phaseLabel: string;
  busy: boolean;
  onRunCompliance: () => void;
  onResolveCompliance: (checkId: string) => void;
  onOverrideCompliance: (checkId: string, reason: string) => void;
}) {
  if (phaseChecks.length === 0) {
    return (
      <Empty className="border-0 p-4 md:p-4">
        <EmptyHeader>
          <EmptyDescription>
            {checks.length === 0
              ? "No compliance checks generated yet. Pick the phase and run checks for the event record."
              : `No ${phaseLabel} checks yet. Run checks to evaluate this phase's rules.`}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const settled = phaseChecks.filter((check) => check.status !== "open");
  return (
          <>
            {/* Open checks need a decision; settled ones stay one click away. */}
            {groupChecksByPhase(phaseChecks.filter((check) => check.status === "open")).map((group) => (
              <section key={group.phase} aria-label={`${group.label} checks`} className="overflow-hidden rounded-md border border-border bg-background">
                <h4 className="flex items-baseline gap-2 border-b border-border bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground">
                  {group.label}
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">{group.checks.length} open</span>
                </h4>
                <ul className="divide-y divide-border">
                  {group.checks.map((check) => (
                    <Phase4ComplianceCheckRow key={check.id} check={check} busy={busy} onResolve={onResolveCompliance} onOverride={onOverrideCompliance} onRunCompliance={onRunCompliance} />
                  ))}
                </ul>
              </section>
            ))}
            {settled.length > 0 ? (
              <details className="overflow-hidden rounded-md border border-border bg-background">
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-foreground">
                  {settled.length} resolved or overridden
                </summary>
                <ul className="divide-y divide-border border-t border-border">
                  {settled.map((check) => (
                    <Phase4ComplianceCheckRow key={check.id} check={check} busy={busy} onResolve={onResolveCompliance} onOverride={onOverrideCompliance} onRunCompliance={onRunCompliance} />
                  ))}
                </ul>
              </details>
            ) : null}
          </>
  );
}

const PHASE_LABELS: Record<string, string> = { planning: "Planning", pre_event: "Pre-event", event_day: "Onsite", closure: "Post-event" };
const PHASE_ORDER = ["planning", "pre_event", "event_day", "closure"];

/** Checks for the same rule can exist once per phase; grouping by phase shows why a title repeats. */
function groupChecksByPhase(checks: PrismComplianceCheck[]) {
  const groups = new Map<string, PrismComplianceCheck[]>();
  for (const check of checks) {
    const phase = check.phase || "other";
    groups.set(phase, [...(groups.get(phase) ?? []), check]);
  }
  const rank = (phase: string) => (PHASE_ORDER.includes(phase) ? PHASE_ORDER.indexOf(phase) : PHASE_ORDER.length);
  return [...groups.entries()]
    .sort(([left], [right]) => rank(left) - rank(right))
    .map(([phase, items]) => ({ phase, label: PHASE_LABELS[phase] ?? "Other checks", checks: items }));
}

function Phase4ComplianceCheckRow({
  check,
  busy,
  onResolve,
  onOverride,
  onRunCompliance,
}: {
  check: PrismComplianceCheck;
  busy: boolean;
  onRunCompliance: () => void;
  onResolve: (checkId: string) => void;
  onOverride: (checkId: string, reason: string) => void;
}) {
  return (
    <li className="px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
            {check.title}
            <Phase4Status value={check.status} label={phase4StatusLabel(check.status)} />
          </p>
          {check.note ? <p className="truncate text-xs text-muted-foreground" title={check.note}>{check.note}</p> : null}
          {check.status === "open" && check.conditionKey === EVENT_DATE_CONDITION_KEY ? (
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
              {eventDateRemediationLinks(check.eventId).map((link) => (
                <a key={link.label} href={link.href} className="text-primary hover:text-primary-strong">{link.label}</a>
              ))}
            </p>
          ) : null}
        </div>
        {check.status === "open" ? (
          <div className="flex shrink-0 gap-1.5">
            <button disabled={busy} onClick={() => onResolve(check.id)} className="h-7 rounded-md bg-success-soft px-2.5 text-xs font-semibold text-success disabled:opacity-60">Resolve</button>
            <button disabled={busy} onClick={() => onOverride(check.id, "PMCM accepted documented operational risk.")} className="h-7 rounded-md bg-attention-soft px-2.5 text-xs font-semibold text-attention disabled:opacity-60">Override</button>
          </div>
        ) : null}
      </div>
      <details className="group mt-1">
        <summary className="w-fit cursor-pointer list-none text-xs font-medium text-primary hover:text-primary-strong">
          <span className="group-open:hidden">Details</span>
          <span className="hidden group-open:inline">Hide details</span>
        </summary>
        <div className="mt-2 space-y-2 text-xs text-muted-foreground">
          {check.overrideReason ? <p className="rounded-md bg-attention-soft px-3 py-2 text-attention">Override: {check.overrideReason}</p> : null}
          {check.evidence.length > 0 ? (
            <ul aria-label="Evidence" className="list-disc pl-5">{check.evidence.map((item) => <li key={item}>{item}</li>)}</ul>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
              <p>No evidence recorded for this check yet. Run checks again to collect it{check.status === "open" ? ", or resolve it with a note" : ""}.</p>
              <button type="button" disabled={busy} onClick={onRunCompliance} className="h-7 rounded-md border border-border bg-background px-2.5 font-semibold text-foreground disabled:opacity-60">Collect evidence</button>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

/** datetime-local holds wall-clock time; submit reads it back as local, so prefill in local time too. */
function toLocalDateTimeInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function ActualEventEndSection({ event, busy, onRecord }: { event: PrismEvent; busy: boolean; onRecord: (input: { actualEndedAt: string; correctionReason?: string }) => Promise<void> }) {
  const [endedAt, setEndedAt] = useState(event.actualEndedAt ? toLocalDateTimeInput(event.actualEndedAt) : "");
  const [reason, setReason] = useState("");
  const hasRecorded = Boolean(event.actualEndedAt);
  async function submit() {
    if (!endedAt || (hasRecorded && !reason.trim())) return;
    await onRecord({ actualEndedAt: new Date(endedAt).toISOString(), ...(reason.trim() ? { correctionReason: reason.trim() } : {}) });
    setReason("");
  }
  return <section className="rounded-lg border border-border bg-card p-5">
    <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-semibold">Record actual end</h3><span className="text-xs text-muted-foreground">{event.actualEndedAt ? formatPortalDateTime(event.actualEndedAt) : "Not recorded"}</span></div>
    <p className="mt-2 text-sm text-muted-foreground">This timestamp opens the seven-day guest feedback window and supports final registration imports.</p>
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm font-semibold">Actual ended at<DateTimePicker value={endedAt} onValueChange={(next) => setEndedAt(next)} className="w-64" /></label>
      {hasRecorded ? (
        <label className="grid gap-1 text-sm font-semibold">Correction reason<Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is the end changing?" className="w-64 font-normal" /></label>
      ) : null}
      <Button disabled={busy || !endedAt || (hasRecorded && !reason.trim())} onClick={() => void submit()}>
        {hasRecorded ? "Correct actual end" : "Record actual end"}
      </Button>
    </div>
  </section>;
}

export function Phase4CloseGatesSection({
  closeGates,
  overrideReason,
  busy,
  onOverrideReason,
  onRefresh,
  onArchive,
  onOpenDestination,
}: {
  closeGates: PrismCloseGates | null;
  overrideReason: string;
  busy: boolean;
  onOverrideReason: (value: string) => void;
  onRefresh: () => void;
  onArchive: () => void;
  onOpenDestination: (destination: CloseGateDestination) => void;
}) {
  return (
    <Card className="gap-0 block rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Archive className="mt-1 size-5 text-attention" />
          <div>
            <h3 className="text-lg font-semibold">Close gates</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">Every gate must pass, or be overridden with a reason, before archiving.</p>
          </div>
        </div>
        <button disabled={busy} onClick={onRefresh} className="h-9 rounded-md border border-border bg-white px-3 text-xs font-semibold disabled:opacity-60">Refresh</button>
      </div>
      <div className="mt-4 space-y-2">
        {closeGates?.gates.map((gate) => {
          const destination = closeGateDestination(gate.key);
          return (
            <div key={gate.key} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border bg-background p-3 text-sm">
              <div className="flex min-w-0 items-start gap-3">
                {gate.passed ? <BadgeCheck className="mt-0.5 size-4 text-success" /> : <XCircle className="mt-0.5 size-4 text-danger" />}
                <div>
                  <p className="font-semibold">{gate.label}</p>
                  <p className="mt-1 text-muted-foreground">{gate.detail}</p>
                </div>
              </div>
              {!gate.passed && destination ? (
                <button type="button" onClick={() => onOpenDestination(destination)} className="h-8 shrink-0 rounded-md border border-border bg-white px-3 text-xs font-semibold text-foreground">
                  {destination.label}
                </button>
              ) : null}
            </div>
          );
        })}
        {!closeGates && (
          <div className="rounded-md bg-muted/40 p-5 text-sm text-muted-foreground">
            Loading close-gate status for this selected event.
          </div>
        )}
        {closeGates?.ready && (
          <div className="flex items-start gap-3 rounded-md border border-success/25 bg-success-soft p-3 text-sm text-success">
            <CheckCircle2 className="mt-0.5 size-4" />
            <div>
              <p className="font-semibold">All close gates passed</p>
              <p className="mt-1">Archive can proceed without an override reason.</p>
            </div>
          </div>
        )}
      </div>
      {!closeGates?.ready && (
        <div className="mt-4">
          <div className="mb-2 flex items-start gap-2 text-xs leading-5 text-attention">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>Override is only for PMCM-approved operational risk.</span>
          </div>
          <textarea value={overrideReason} onChange={(event) => onOverrideReason(event.target.value)} placeholder="Required PMCM override reason if gates are not complete" className="min-h-20 w-full rounded-md border border-border bg-white p-3 text-sm" />
        </div>
      )}
      <button disabled={busy || (!closeGates?.ready && !overrideReason)} onClick={onArchive} className="mt-4 h-10 w-full rounded-md bg-ink px-3 text-sm font-semibold text-ink-foreground disabled:opacity-60">
        Archive event
      </button>
    </Card>
  );
}

export function Phase4InsightsSection({
  latestInsight,
  busy,
  onGenerate,
}: {
  latestInsight?: PrismEventInsight;
  busy: boolean;
  onGenerate: () => void;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Lightbulb className="mt-1 size-5 text-attention" />
          <div>
            <h3 className="text-lg font-semibold">Post-event insights</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">A summary of what happened, kept for planning future events.</p>
          </div>
        </div>
        <button disabled={busy} onClick={onGenerate} className="h-10 rounded-md bg-ink px-3 text-sm font-semibold text-ink-foreground disabled:opacity-60">
          Generate insights
        </button>
      </div>
      {latestInsight ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="rounded-md border border-border bg-background p-4">
            <p className="font-semibold">{latestInsight.summary}</p>
            <div className="mt-3 space-y-2 text-sm text-muted-foreground">
              {latestInsight.highlights.map((item) => <p key={item}>{item}</p>)}
            </div>
          </div>
          <div className="rounded-md border border-border bg-background p-4 text-sm">
            <p className="font-semibold">Financial snapshot</p>
            <p className="mt-2 text-muted-foreground">Billed: {money.format(latestInsight.financialSummary.totalBilled ?? 0)}</p>
            <p className="text-muted-foreground">Outstanding: {money.format(latestInsight.financialSummary.outstandingAmount ?? 0)}</p>
            <p className="mt-3 text-xs text-muted-foreground">PMCM-only notes. These never appear on client, supplier, or guest portals.</p>
            <p className="mt-3 text-xs text-muted-foreground">{latestInsight.privateNotes}</p>
          </div>
          <div className="rounded-md border border-border bg-background p-4 text-sm lg:col-span-2">
            <p className="font-semibold">Coordinator staffing</p>
            {latestInsight.dimensions?.coordinators ? (
              <>
                <p className="mt-2 text-muted-foreground">{latestInsight.dimensions.coordinators.summary}</p>
                {latestInsight.dimensions.coordinators.evidence.length > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Evidence: {latestInsight.dimensions.coordinators.evidence.join(" · ")}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 text-muted-foreground">
                This insight predates coordinator staffing data. Generate a new insight to include assignment and reliability history.
              </p>
            )}
          </div>
        </div>
      ) : (
        <Empty className="mt-5 border-0 p-4 md:p-4">
          <EmptyHeader>
            <EmptyDescription>Generate the first insights summary after close data is ready.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </section>
  );
}

type CloseGate = PrismCloseGates["gates"][number];

const gateNumberClass = (lead: boolean) =>
  cx("grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold", lead ? "border-primary text-primary" : "border-border text-muted-foreground");

/** An open gate whose own closure step opens under it, so it is cleared in place; the first open gate starts open. */
function InlineGateRow({
  gate,
  index,
  lead,
  open,
  buttonLabel,
  onToggle,
  children,
}: {
  gate: CloseGate;
  index: number;
  lead: boolean;
  open: boolean;
  buttonLabel: string;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <li className={cx(lead && "-mx-5 bg-primary/5 px-5")}>
      <details open={open} onToggle={(e) => onToggle(e.currentTarget.open)} className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-3 py-3">
          <span className="flex min-w-0 flex-1 basis-64 items-start gap-3">
            <span aria-hidden className={gateNumberClass(lead)}>{index + 1}</span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">{gate.label}<span className="sr-only">, open</span></span>
              <span className="block text-sm text-muted-foreground">{gate.detail}</span>
            </span>
          </span>
          <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground">
            <span className="group-open:hidden">{buttonLabel}</span>
            <span className="hidden group-open:inline">Hide</span>
          </span>
        </summary>
        {children ? <div className="mb-4 rounded-lg border border-border bg-card p-4">{children}</div> : null}
      </details>
    </li>
  );
}

/** A passed gate, or an open one with a button to the place that clears it. */
function LinkedGateRow({
  gate,
  index,
  lead,
  destination,
  onOpenDestination,
}: {
  gate: CloseGate;
  index: number;
  lead: boolean;
  destination: CloseGateDestination | null;
  onOpenDestination: (destination: CloseGateDestination) => void;
}) {
  return (
    <li className={cx("flex flex-wrap items-start justify-between gap-3 py-3", lead && "-mx-5 bg-primary/5 px-5")}>
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <span aria-hidden className={gate.passed ? "grid size-6 shrink-0 place-items-center rounded-full bg-success text-xs font-semibold text-success-foreground" : gateNumberClass(lead)}>
          {gate.passed ? "✓" : index + 1}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{gate.label}<span className="sr-only">{gate.passed ? ", passed" : ", open"}</span></p>
          <p className="text-sm text-muted-foreground">{gate.detail}</p>
        </div>
      </div>
      {destination ? (
        <button
          type="button"
          onClick={() => onOpenDestination(destination)}
          className={lead ? "h-9 shrink-0 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90" : "h-9 shrink-0 rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground hover:bg-surface-raised"}
        >
          {destination.label}
        </button>
      ) : null}
    </li>
  );
}
