import type { PrismLifecycleStage } from "@prism/types";
import { eventWorkspaceHref } from "@/features/event-dashboard/shell/model/event-dashboard-routing";

const PASSED_TONES =["approved", "resolved", "overridden", "generated", "sent"];
const OPEN_TONES = ["draft", "issued", "open"];

export const COMPLIANCE_PHASES = ["planning", "pre_event", "event_day", "closure"] as const;
export type CompliancePhase = (typeof COMPLIANCE_PHASES)[number];

export const EVENT_DATE_CONDITION_KEY = "event_date_relative_to_now";

export function eventDateRemediationLinks(eventId: string) {
  return [
    { label: "Open Post-event", href: eventWorkspaceHref(eventId, "closure") },
    { label: "Record a postponement", href: `${eventWorkspaceHref(eventId, "briefing")}?part=changes` },
  ];
}

export function isCompliancePhase(value: string): value is CompliancePhase {
  return (COMPLIANCE_PHASES as readonly string[]).includes(value);
}

export function appliesToCompliancePhase(phases: string | undefined, phase: CompliancePhase) {
  const list = (phases ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  return list.length === 0 || list.includes(phase);
}

export function openComplianceChecksByPhase(checks: ReadonlyArray<{ phase?: string; status: string }>) {
  const counts = Object.fromEntries(COMPLIANCE_PHASES.map((phase) => [phase, 0])) as Record<CompliancePhase, number>;
  for (const check of checks) {
    if (check.status !== "open") continue;
    for (const phase of COMPLIANCE_PHASES) if (check.phase && appliesToCompliancePhase(check.phase, phase)) counts[phase] += 1;
  }
  return counts;
}

export function compliancePhaseForStage(stage: PrismLifecycleStage): CompliancePhase {
  if (stage === "event_day") return "event_day";
  if (stage === "closure_archive") return "closure";
  return "planning";
}

export const CLOSURE_TABS = [
  { id: "wrap-up", label: "Wrap up" },
  { id: "feedback", label: "Feedback & reviews" },
  { id: "deliverables", label: "Deliverables" },
  { id: "archive", label: "Archive" },
] as const;

export type ClosureTabId = (typeof CLOSURE_TABS)[number]["id"];

export type CloseGateDestination =
  | { kind: "closure-tab"; tabId: ClosureTabId; label: string }
  | { kind: "event-tab"; tab: "billing" | "live-ops" | "files"; label: string };

const CLOSE_GATE_DESTINATIONS: Record<string, CloseGateDestination> = {
  documents: { kind: "closure-tab", tabId: "deliverables", label: "Open Deliverables" },
  billing: { kind: "event-tab", tab: "billing", label: "Open Billing" },
  logistics: { kind: "closure-tab", tabId: "wrap-up", label: "Open Wrap up" },
  issues: { kind: "event-tab", tab: "live-ops", label: "Open Live ops" },
  feedback: { kind: "closure-tab", tabId: "feedback", label: "Open Feedback & reviews" },
  requested_files: { kind: "event-tab", tab: "files", label: "Open Files" },
};

export function closeGateDestination(gateKey: string): CloseGateDestination | null {
  return CLOSE_GATE_DESTINATIONS[gateKey] ?? null;
}

export function phase4StatusLabel(value: string) {
  const text = value.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function phase4StatusTone(value: string, passed?: boolean) {
  if (passed || PASSED_TONES.includes(value)) return "text-success";
  if (OPEN_TONES.includes(value)) return "text-attention";
  return "text-danger";
}

export function phase4ArchiveStatus(archived: boolean, ready?: boolean) {
  if (archived) return { label: "Archived", toneKey: "approved" };
  if (ready) return { label: "Ready for archive", toneKey: "approved" };
  return { label: "Not ready to archive", toneKey: "open" };
}
