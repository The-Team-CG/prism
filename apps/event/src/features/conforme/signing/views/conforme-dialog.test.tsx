/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismConformeDraft, PrismConformeExecution, PrismInquiry } from "@prism/types";
import { ConformeDialog } from "./conforme-dialog";

const useCases = vi.hoisted(() => ({
  loadConformeDraft: vi.fn(),
  loadLatestConforme: vi.fn(),
  prepareConforme: vi.fn(),
  downloadConformePdf: vi.fn(),
  uploadSignedConformeScan: vi.fn(),
}));
vi.mock("../use-cases/conforme-signing", () => useCases);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const inquiry = { id: "inq_1", clientName: "JL Botor", companyName: "HIMAP", eventName: "Year End Party" } as PrismInquiry;

const draft: PrismConformeDraft = {
  source: {
    number: "CF-2026-ABC123", version: 1, issuedOn: "2026-11-23",
    client: { companyName: "HIMAP", contactName: "JL Botor", email: "jl@himap.test" },
    event: { name: "Year End Party", date: "2026-12-10", venue: "Shangri-La BGC" },
    proposal: { versionNumber: 2, title: "Event management", option: null },
    categories: [{ category: "Onsite Event Management", subtotal: 100_000, items: [{ description: "Crew", quantity: 10 }] }],
    payTo: [{ label: "BDO", details: "00 143 802 4101" }],
  },
  defaultNotes: ["Crew meals by the client"],
  approver: { title: "CEO & Founder", phone: "0917 8344978", mark: { kind: "typed", name: "Mys Sandico" } },
};

function waiting(): PrismConformeExecution {
  return {
    id: "cfx_1", inquiryId: "inq_1", eventId: null, templateVersion: 1, documentSha256: "a".repeat(64),
    document: { kind: "text", text: "earlier" }, status: "awaiting_client", createdAt: "2026-11-23T01:00:00Z", completedAt: null, signatures: [],
  };
}

describe("ConformeDialog", () => {
  it("previews the conforme with 12% VAT by default, and sends what PMCM set, signed with their saved approval", async () => {
    useCases.loadLatestConforme.mockResolvedValue(null);
    useCases.loadConformeDraft.mockResolvedValue(draft);
    useCases.prepareConforme.mockResolvedValue({ ...waiting(), templateVersion: 1 });
    const onChanged = vi.fn();
    render(<ConformeDialog inquiry={inquiry} onChanged={onChanged} onClose={vi.fn()} />);

    expect(await screen.findByText("12% VAT", { selector: "dt" })).toBeTruthy();
    expect(screen.getByText("₱112,000.00")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "12% VAT" }));
    expect(screen.queryByText("₱112,000.00")).toBeNull();
    // The saved signature opens in Type; choosing Type again keeps it.
    fireEvent.click(screen.getByRole("button", { name: "Type" }));
    expect(screen.getAllByText("₱100,000.00").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Sign and send to the client" }));
    await waitFor(() => expect(useCases.prepareConforme).toHaveBeenCalledWith("inq_1", {
      vatEnabled: false,
      notes: ["Crew meals by the client"],
      approver: { mark: { kind: "typed", name: "Mys Sandico" }, title: "CEO & Founder", phone: "0917 8344978" },
    }));
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("asks PMCM to sign before sending when it has no saved approval", async () => {
    useCases.loadLatestConforme.mockResolvedValue(null);
    useCases.loadConformeDraft.mockResolvedValue({ ...draft, approver: null });
    render(<ConformeDialog inquiry={inquiry} onChanged={vi.fn()} onClose={vi.fn()} />);

    const send = await screen.findByRole("button", { name: "Sign and send to the client" });
    expect(send.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("Your title"), { target: { value: "Account manager" } });
    fireEvent.click(screen.getByRole("button", { name: "Type" }));
    fireEvent.change(screen.getByLabelText("Your signature: type your name"), { target: { value: "Rina Cruz" } });
    expect(send.hasAttribute("disabled")).toBe(false);
  });

  it("replaces a version still waiting for the client, and takes a signed paper copy", async () => {
    useCases.loadLatestConforme.mockResolvedValue(waiting());
    useCases.loadConformeDraft.mockResolvedValue({ ...draft, source: { ...draft.source, version: 2 } });
    render(<ConformeDialog inquiry={inquiry} onChanged={vi.fn()} onClose={vi.fn()} />);

    expect(await screen.findByRole("button", { name: "Sign and send version 2" })).toBeTruthy();
    expect(screen.getByText("Signed on paper?")).toBeTruthy();
  });

  it("explains why the conforme can't be prepared yet", async () => {
    useCases.loadLatestConforme.mockResolvedValue(null);
    useCases.loadConformeDraft.mockRejectedValue(new Error("The conforme comes after the proposal."));
    render(<ConformeDialog inquiry={inquiry} onChanged={vi.fn()} onClose={vi.fn()} />);

    expect(await screen.findByText("The conforme comes after the proposal.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sign and send/ })).toBeNull();
  });
});
