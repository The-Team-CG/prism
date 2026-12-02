import { describe, expect, it } from "vitest";
import {
  closeGateDestination,
  appliesToCompliancePhase,
  compliancePhaseForStage,
  openComplianceChecksByPhase,
  isCompliancePhase,
  CLOSURE_TABS,
  phase4ArchiveStatus,
  phase4StatusLabel,
  phase4StatusTone,
} from "./phase4-workspace-rules";

describe("phase4-workspace-rules", () => {
  it("runs closure tabs in order with Archive last, unnumbered so they read as sections, not a wizard", () => {
    expect(CLOSURE_TABS.map((tab) => [tab.id, tab.label])).toEqual([
      ["wrap-up", "Wrap up"],
      ["feedback", "Feedback & reviews"],
      // UAT 7.9: rules and compliance have their own event page, so they are no longer a Post-event step.
      ["deliverables", "Deliverables"],
      ["archive", "Archive"],
    ]);
  });

  it("sends each unpassed archive gate to the place that resolves it", () => {
    expect(closeGateDestination("documents")).toEqual({ kind: "closure-tab", tabId: "deliverables", label: "Open Deliverables" });
    expect(closeGateDestination("billing")).toEqual({ kind: "event-tab", tab: "billing", label: "Open Billing" });
    expect(closeGateDestination("logistics")).toEqual({ kind: "closure-tab", tabId: "wrap-up", label: "Open Wrap up" });
    expect(closeGateDestination("issues")).toEqual({ kind: "event-tab", tab: "live-ops", label: "Open Live ops" });
    expect(closeGateDestination("feedback")).toMatchObject({ kind: "closure-tab", tabId: "feedback" });
    expect(closeGateDestination("unknown_gate")).toBeNull();
  });

  it("writes status words in sentence case", () => {
    expect(phase4StatusLabel("open")).toBe("Open");
    expect(phase4StatusLabel("not_applicable")).toBe("Not applicable");
  });

  it("maps archive status copy", () => {
    expect(phase4ArchiveStatus(true, false)).toEqual({ label: "Archived", toneKey: "approved" });
    expect(phase4ArchiveStatus(false, true)).toEqual({ label: "Ready for archive", toneKey: "approved" });
    expect(phase4ArchiveStatus(false, false)).toEqual({ label: "Not ready to archive", toneKey: "open" });
  });

  it("starts a compliance run in the phase the event is in, not always Planning", () => {
    expect(compliancePhaseForStage("briefing_proposal")).toBe("planning");
    expect(compliancePhaseForStage("planning")).toBe("planning");
    expect(compliancePhaseForStage("event_day")).toBe("event_day");
    expect(compliancePhaseForStage("closure_archive")).toBe("closure");
    expect(isCompliancePhase("closure")).toBe(true);
    expect(isCompliancePhase("Planning")).toBe(false);
  });

  it("matches checks and rules to a phase, with phase-less ones under every phase", () => {
    expect(appliesToCompliancePhase("event_day,closure", "closure")).toBe(true);
    expect(appliesToCompliancePhase("event_day, closure", "planning")).toBe(false);
    expect(appliesToCompliancePhase(undefined, "pre_event")).toBe(true);
    expect(openComplianceChecksByPhase([
      { phase: "planning", status: "open" },
      { phase: "planning", status: "resolved" },
      { phase: "event_day", status: "open" },
      { status: "open" },
    ])).toEqual({ planning: 1, pre_event: 0, event_day: 1, closure: 0 });
  });

  it("maps status tones and rule layers", () => {
    expect(phase4StatusTone("approved")).toContain("success");
    expect(phase4StatusTone("open")).toContain("attention");
  });
});
