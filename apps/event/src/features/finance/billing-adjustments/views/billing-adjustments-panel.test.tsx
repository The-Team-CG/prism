/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismBillingCorrection, PrismUrgentIssue } from "@prism/types";
import { BillingAdjustmentsPanel } from "./billing-adjustments-panel";

const { loadBilling, resolveCorrection, postEventAddenda, readStoredEventSession } = vi.hoisted(() => ({
  loadBilling: vi.fn(),
  resolveCorrection: vi.fn(),
  postEventAddenda: vi.fn(async () => []),
  readStoredEventSession: vi.fn(),
}));
vi.mock("@/app/lib/session", () => ({ readStoredEventSession }));
vi.mock("../data/billing-adjustment-repository", () => ({
  billingAdjustmentRepository: { loadBilling, resolveCorrection, postEventAddenda },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function correction(overrides: Partial<PrismBillingCorrection> = {}): PrismBillingCorrection {
  return {
    id: "corr_1",
    eventId: "evt_1",
    statementId: "bill_1",
    reason: "Tax line is incorrect",
    severity: "amount_discrepancy",
    correctedTotalAmount: null,
    status: "pending",
    requestedBy: "Ms. Mys",
    requestedById: "usr_pmcm",
    resolvedBy: null,
    resolutionNotes: null,
    createdAt: "2026-10-10T00:00:00.000Z",
    resolvedAt: null,
    ...overrides,
  };
}

function renderPanelWith(corrections: PrismBillingCorrection[], viewer: { id: string; name: string }) {
  readStoredEventSession.mockReturnValue(viewer);
  loadBilling.mockResolvedValue({ billingCorrections: corrections, billingDisputes: [], additionalBillings: [] });
  render(<BillingAdjustmentsPanel eventId="evt_1" statements={[]} billingSources={[]} payments={[]} urgentIssues={[]} />);
}

function buttonFor(name: string) {
  return screen.getByRole("button", { name }) as HTMLButtonElement;
}

describe("BillingAdjustmentsPanel correction approval", () => {
  it("blocks the requester from approving their own correction but keeps rejection available", async () => {
    renderPanelWith([correction()], { id: "usr_pmcm", name: "Ms. Mys" });

    await screen.findByText(/You requested this correction/);
    expect(buttonFor("Approve").disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText("Rejection reason (required to reject)"), { target: { value: "Withdrawing the request" } });
    expect(buttonFor("Reject").disabled).toBe(false);
    fireEvent.click(buttonFor("Reject"));

    await waitFor(() => expect(resolveCorrection).toHaveBeenCalledWith("evt_1", "corr_1", { action: "reject", resolutionNotes: "Withdrawing the request" }));
  });

  it("lets a different PMCM user approve the same correction", async () => {
    resolveCorrection.mockResolvedValue(correction({ status: "approved" }));
    renderPanelWith([correction()], { id: "usr_approver", name: "PMCM Approver" });

    await waitFor(() => expect(buttonFor("Approve").disabled).toBe(false));
    fireEvent.click(buttonFor("Approve"));

    await waitFor(() => expect(resolveCorrection).toHaveBeenCalledWith("evt_1", "corr_1", expect.objectContaining({ action: "approve" })));
  });

  it("lets the requester approve a typo correction, since it changes no amount and needs no second approver", async () => {
    renderPanelWith([correction({ severity: "typo_correction" })], { id: "usr_pmcm", name: "Ms. Mys" });

    await screen.findByText("Severity: Typo correction");
    expect(buttonFor("Approve").disabled).toBe(false);
  });

  it("matches legacy corrections without a requester id on the stored requester name", async () => {
    renderPanelWith([correction({ requestedById: null })], { id: "usr_pmcm", name: "Ms. Mys" });

    await screen.findByText(/You requested this correction/);
    expect(buttonFor("Approve").disabled).toBe(true);
  });
});

describe("BillingAdjustmentsPanel creation flows", () => {
  it("keeps each creation form closed until its button opens it, and links a post-event charge to the event's urgent issues", async () => {
    readStoredEventSession.mockReturnValue({ id: "usr_pmcm", name: "Ms. Mys" });
    loadBilling.mockResolvedValue({ billingCorrections: [], billingDisputes: [], additionalBillings: [] });
    render(
      <BillingAdjustmentsPanel
        eventId="evt_1"
        statements={[]}
        billingSources={[]}
        payments={[]}
        urgentIssues={[{ id: "issue_1", title: "Walk-in queue" } as PrismUrgentIssue]}
      />,
    );

    expect(screen.queryByLabelText("Urgent issue behind it")).toBeNull();
    // Nothing is open yet, so there is no addendum to send.
    expect(screen.queryByRole("button", { name: /Sign and send addendum/ })).toBeNull();
    fireEvent.click(buttonFor("Add a charge"));

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Urgent issue behind it" }), { key: "Enter" });
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["None", "Walk-in queue"]);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(buttonFor("Close form").getAttribute("aria-expanded")).toBe("true");
  });
});
