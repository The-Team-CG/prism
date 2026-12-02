/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PrismSupplierCategory, PrismSupplierQuoteRoundComparison } from "@prism/types";
import { SupplierQuotePlanner } from "./supplier-quote-planner";

const { quoteFiles } = vi.hoisted(() => ({ quoteFiles: vi.fn() }));
vi.mock("@/features/files/library", () => ({ useQuoteRequestFiles: quoteFiles }));
vi.mock("../view-models/use-quote-versions", () => ({ useQuoteVersions: () => ({ versions: [], loading: false }) }));

const categories: PrismSupplierCategory[] = ["Production", "Catering"].map((name) => ({
  id: name, name, slug: name.toLowerCase(), active: true, sortOrder: 0, reviewDimensions: [],
}));

describe("SupplierQuotePlanner", () => {
  it("discards a comparison that finishes after the user selects another category", async () => {
    let finish: ((result: PrismSupplierQuoteRoundComparison) => void) | undefined;
    const comparison = new Promise<PrismSupplierQuoteRoundComparison>((resolve) => { finish = resolve; });
    render(<SupplierQuotePlanner eventId="event-a" categories={categories} suppliers={[]} quotes={[]} requests={[{
      id: "request-a", eventId: "event-a", categoryId: "Production", category: "Production", roundId: "round-a", roundNumber: 1,
      supplierName: "Previous category supplier", message: "", confidentialBid: false, status: "open", createdAt: "2026-10-01",
    }]} busy={false} onRequestQuotes={vi.fn()} onSelectQuote={vi.fn()} onLogQuote={vi.fn()} onCompareRound={() => comparison} onSetAvailability={vi.fn()} onAskRevision={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Round 1" }));
    const categoryTrigger = screen.getByRole("combobox", { name: "Supplier category" });
    fireEvent.keyDown(categoryTrigger, { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "Catering" }));
    await act(async () => {
      if (!finish) throw new Error("Comparison did not start");
      finish({ id: "round-a", eventId: "event-a", category: "Production", roundNumber: 1, status: "open", bids: [{
        id: "quote-a", requestId: "request-a", supplierName: "Previous category supplier", amount: 1000, inclusions: [], paymentTerms: "", notes: "", outsideAcceptableRange: false, status: "submitted", revisionNumber: 1, previousAmount: null,
      }] });
      await comparison;
    });
    expect(screen.queryByText("Previous category supplier")).toBeNull();
    expect(categoryTrigger.textContent).toBe("Catering");
  });

  it("sends PMCM's note and the event files PMCM picks, including one uploaded in the dialog, with the quote request (UAT PRO-4)", async () => {
    const upload = vi.fn(async () => "file_specs");
    quoteFiles.mockReturnValue({
      files: [
        { id: "file_plan", name: "Floor plan.pdf", size: 2048, audience: "Shared with client" },
        { id: "file_moodboard", name: "Moodboard.png", size: 4096, audience: "From the client" },
      ],
      uploading: false, error: null, upload,
    });
    const onRequestQuotes = vi.fn(async () => undefined);
    const supplier = { id: "sup-a", name: "Stage Works", categoryId: "Production", tier: "tier_1" } as never;
    render(<SupplierQuotePlanner eventId="event-a" categories={categories} suppliers={[supplier]} quotes={[]} requests={[]} busy={false}
      onRequestQuotes={onRequestQuotes} onSelectQuote={vi.fn()} onLogQuote={vi.fn()} onCompareRound={vi.fn()} onSetAvailability={vi.fn()} onAskRevision={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Request quotes" }));
    expect(screen.getByText(/the client doesn.t see it/)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /Floor plan\.pdf/ }));
    fireEvent.change(screen.getByLabelText("Upload a file for the suppliers"), { target: { files: [new File(["specs"], "Specs.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(screen.getByText(/2 attached/)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Note for the suppliers/), { target: { value: "  Two stage options.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send requests" }));

    await waitFor(() => expect(onRequestQuotes).toHaveBeenCalledWith(expect.objectContaining({ supplierIds: ["sup-a"], fileObjectIds: ["file_plan", "file_specs"], note: "Two stage options." })));
  });

  it("shows what changed in a revised bid, and asks a supplier for another revised quote with what to change and a due date", async () => {
    const onAskRevision = vi.fn(async () => true);
    render(<SupplierQuotePlanner eventId="event-a" categories={categories} suppliers={[]} requests={[{
      id: "request-a", eventId: "event-a", supplierId: "sup-a", categoryId: "Production", category: "Production", roundId: "round-a", roundNumber: 1,
      supplierName: "Stage Works", message: "", confidentialBid: false, status: "revised", createdAt: "2026-10-01",
    }]} quotes={[{
      id: "quote-a", requestId: "request-a", supplierId: "sup-a", categoryId: "Production", category: "Production", supplierName: "Stage Works",
      amount: 420000, previousAmount: 450000, revisionNumber: 2, inclusions: [], paymentTerms: "", notes: "", outsideAcceptableRange: false, status: "revised", createdAt: "2026-10-02",
    }]} busy={false} onRequestQuotes={vi.fn()} onSelectQuote={vi.fn()} onLogQuote={vi.fn()} onCompareRound={vi.fn()} onSetAvailability={vi.fn()} onAskRevision={onAskRevision} />);

    expect(screen.getByText("Version 2 · was ₱450,000")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ask for a revised quote" }));
    fireEvent.change(screen.getByLabelText(/What should change/), { target: { value: "  Bring it under 400,000.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send the ask" }));

    await waitFor(() => expect(onAskRevision).toHaveBeenCalledWith("quote-a", { note: "Bring it under 400,000.", dueDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }));
  });

  it("logs a quote a supplier gave by phone against its open request", async () => {
    const onLogQuote = vi.fn(async () => true);
    render(<SupplierQuotePlanner eventId="event-a" categories={categories} suppliers={[]} quotes={[]} requests={[{
      id: "request-a", eventId: "event-a", supplierId: "sup-a", categoryId: "Production", category: "Production", roundId: "round-a", roundNumber: 1,
      supplierName: "Stage Works", message: "", confidentialBid: false, status: "open", createdAt: "2026-10-01",
    }]} busy={false} onRequestQuotes={vi.fn()} onSelectQuote={vi.fn()} onLogQuote={onLogQuote} onCompareRound={vi.fn()} onSetAvailability={vi.fn()} onAskRevision={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Log a quote from Stage Works" }));
    fireEvent.change(screen.getByLabelText("Amount (PHP)"), { target: { value: "45,000" } });
    fireEvent.change(screen.getByLabelText("Inclusions, one per line"), { target: { value: "Stage\nLighting" } });
    fireEvent.click(screen.getByRole("button", { name: "Save quote" }));

    await waitFor(() => expect(onLogQuote).toHaveBeenCalledWith(expect.objectContaining({ requestId: "request-a", supplierId: "sup-a", amount: 45000, inclusions: ["Stage", "Lighting"], status: "received" })));
  });
});
