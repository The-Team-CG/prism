/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProposalDocument, proposalPrintHtml, type ProposalDocumentContent } from "@prism/ui/proposal-document";

afterEach(cleanup);

const content: ProposalDocumentContent = {
  title: "Ayala Gala proposal",
  versionNumber: 2,
  issuedAt: "2026-11-20T02:00:00.000Z",
  revisionNote: "Lower styling budget",
  summary: "Executive Summary\nAn evening for 200 guests.\n\nEvent Concept\nGarden lights and live strings.",
  packages: [
    { total: 500000, categories: [{ category: "Venue", subtotal: 300000, items: [{ description: "Ballroom", quantity: 1 }] }, { category: "Styling", subtotal: 200000, items: [{ description: "Centerpieces", quantity: 20 }] }] },
    { total: 650000, categories: [{ category: "Venue", subtotal: 650000, items: [{ description: "Garden pavilion", quantity: 1 }] }] },
  ],
};

describe("the proposal the client reads (UAT 4.7)", () => {
  it("shows the text under its headings and each option by category with subtotals and its total", () => {
    render(<ProposalDocument content={content} />);
    expect(screen.getByText("Version 2 · sent November 20, 2026")).toBeTruthy();
    expect(screen.getByText(/Lower styling budget/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Event Concept" })).toBeTruthy();

    const optionA = screen.getByRole("region", { name: "Option A" });
    expect(within(optionA).getByText("Centerpieces")).toBeTruthy();
    expect(within(optionA).getByText("× 20")).toBeTruthy();
    expect(within(optionA).getByText("₱500,000")).toBeTruthy();
    // One category, so its subtotal and the option's total are the same figure.
    expect(within(screen.getByRole("region", { name: "Option B" })).getAllByText("₱650,000")).toHaveLength(2);
  });

  it("prints the same proposal as a standalone page with the client's text escaped", () => {
    const html = proposalPrintHtml({ ...content, title: "<script>alert(1)</script>" }, "Ayala Gala");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Option B");
    expect(html).toContain("₱650,000");
  });
});
