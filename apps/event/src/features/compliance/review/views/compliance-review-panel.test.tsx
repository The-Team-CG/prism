/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption } from "@/test-support/select-test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const addRisk = vi.fn(async (_input: Record<string, unknown>) => undefined);
const updateRisk = vi.fn(async (_riskId: string, _input: Record<string, unknown>) => true);
const viewModel = {
  runs: [{ id: "run_1", eventId: "evt_1", phase: "planning", trigger: "manual", status: "completed", startedAt: "2026-10-01T00:00:00.000Z", ruleCount: 1, createdAt: "2026-10-01T00:00:00.000Z", checks: [{ id: "c1", eventId: "evt_1", layer: "Must-Fix", title: "Supplier contracts ready", status: "open", note: "", evaluationStatus: "not_satisfied", evidence: [], definitionStatus: "DERIVED", remediation: "Attach the final quotation." }] }],
  risks: [
    { id: "r1", phase: "event_day", title: "Generator failure", severity: "critical", likelihood: "high", impact: "high", status: "open", owner: "PMCM", mitigation: "Rent a backup" },
    { id: "r2", phase: "planning", title: "Rule-raised risk", severity: "medium", likelihood: null, impact: null, status: "open", owner: "", mitigation: "" },
  ],
  busy: false,
  error: null,
  addRisk,
  updateRisk,
};

vi.mock("../view-models/use-compliance-review-view-model", () => ({ useComplianceReviewViewModel: () => viewModel }));

import { ComplianceReviewPanel } from "./compliance-review-panel";

afterEach(() => {
  cleanup();
  addRisk.mockClear();
  updateRisk.mockClear();
});

describe("ComplianceReviewPanel readiness", () => {
  it("states the verdict, the layer counts and what blocks readiness", () => {
    render(<ComplianceReviewPanel eventId="evt_1" />);

    expect(screen.getByText("Not ready: 1 Must-Fix item to clear.")).toBeTruthy();
    expect(screen.getByRole("row", { name: /Must-Fix 1 1 0 0/ })).toBeTruthy();
    expect(screen.getByText(/Attach the final quotation./)).toBeTruthy();
  });
});

describe("ComplianceReviewPanel risks", () => {
  it("lists only the risks filed under the phase on show when asked to", () => {
    const { rerender } = render(<ComplianceReviewPanel eventId="evt_1" phase="planning" risksForPhaseOnly />);
    expect(screen.getByRole("heading", { name: "Recorded Planning risks" })).toBeTruthy();
    expect(screen.getByText("Rule-raised risk")).toBeTruthy();
    expect(screen.queryByText("Generator failure")).toBeNull();

    rerender(<ComplianceReviewPanel eventId="evt_1" phase="pre_event" risksForPhaseOnly />);
    expect(screen.getByText("No Pre-event risks recorded for this event.")).toBeTruthy();

    rerender(<ComplianceReviewPanel eventId="evt_1" phase="planning" />);
    expect(screen.getByText("Generator failure")).toBeTruthy();
  });

  it("shows likelihood and impact only for risks that have them", () => {
    render(<ComplianceReviewPanel eventId="evt_1" />);

    expect(screen.getByText(/Critical · likelihood high, impact high · Open/)).toBeTruthy();
    expect(screen.getByText(/Medium · Open · Owner: Unassigned/)).toBeTruthy();
  });

  it("records a risk with its ratings and leaves severity to the API", () => {
    render(<ComplianceReviewPanel eventId="evt_1" />);

    fireEvent.change(screen.getByLabelText("Risk"), { target: { value: "Venue power cut" } });
    fireEvent.change(screen.getByLabelText("Mitigation"), { target: { value: "Generator on site" } });
    chooseSelectOption(screen.getByLabelText("Likelihood"), "High");
    chooseSelectOption(screen.getByLabelText("Impact"), "Low");
    expect(screen.getByText("Recorded as Medium severity.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Record risk" }));

    expect(addRisk).toHaveBeenCalledWith(expect.objectContaining({ title: "Venue power cut", likelihood: "high", impact: "low" }));
    expect(addRisk.mock.calls[0]?.[0]).not.toHaveProperty("severity");
  });

  it("moves a risk to mitigated with its owner, mitigation and the reason it changed", async () => {
    render(<ComplianceReviewPanel eventId="evt_1" />);

    fireEvent.click(screen.getByRole("button", { name: "Update Generator failure" }));
    const editor = screen.getByRole("form", { name: "Update Generator failure" });
    fireEvent.click(within(editor).getByRole("radio", { name: "Mitigated" }));
    fireEvent.change(within(editor).getByLabelText("Owner"), { target: { value: "Site lead" } });
    fireEvent.change(within(editor).getByLabelText("Why it changed (optional)"), { target: { value: "Backup generator on site" } });
    fireEvent.click(within(editor).getByRole("button", { name: "Save risk" }));

    await waitFor(() => expect(updateRisk).toHaveBeenCalledWith("r1", { status: "mitigated", owner: "Site lead", mitigation: "Rent a backup", reason: "Backup generator on site" }));
  });
});
