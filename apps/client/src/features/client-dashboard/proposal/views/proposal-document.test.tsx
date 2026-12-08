/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProposalDocument, proposalPrintHtml, type ProposalDocumentContent } from "@prism/ui/proposal-document";
import { ConformeDocument } from "@prism/ui/conforme-document";
import type { PrismConformeDocument } from "@prism/types";

afterEach(cleanup);

const content: ProposalDocumentContent = {
  title: "Ayala Gala proposal",
  versionNumber: 2,
  issuedAt: "2026-11-20T02:00:00.000Z",
  revisionNote: "Lower styling budget",
  summary: "Executive Summary\nAn evening for 200 guests.\n\nEvent Concept\nGarden lights and live strings.",
  packages: [
    { total: 500000, categories: [{ category: "Venue", subtotal: 300000, items: [{ description: "Ballroom", quantity: 1 }] }, { category: "Styling", subtotal: 200000, items: [{ description: "Centerpieces", quantity: 20 }] }, { category: "Photo booth", subtotal: 0, items: [{ description: "Three hours", quantity: 1 }] }] },
    { total: 650000, categories: [{ category: "Venue", subtotal: 650000, items: [{ description: "Garden pavilion", quantity: 1 }] }] },
  ],
};

describe("the proposal the client reads (UAT 4.7)", () => {
  it("shows the text under its headings and each option by category with subtotals and its total", () => {
    render(<ProposalDocument content={content} />);
    expect(screen.getByRole("img", { name: "PMCM Events Management" })).toBeTruthy();
    expect(screen.getByText("Version 2 · sent November 20, 2026")).toBeTruthy();
    expect(screen.getByText(/Lower styling budget/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Event Concept" })).toBeTruthy();

    const optionA = screen.getByRole("region", { name: "Option A" });
    expect(within(optionA).getByText("Centerpieces")).toBeTruthy();
    expect(within(optionA).getByText("× 20")).toBeTruthy();
    expect(within(optionA).getByText("FREE")).toBeTruthy();
    expect(within(optionA).getByText("₱500,000")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Option B" })).getAllByText("₱650,000")).toHaveLength(2);
  });

  it("prints the same proposal as a standalone page with the client's text escaped", () => {
    const html = proposalPrintHtml({ ...content, title: "<script>alert(1)</script>" }, "Ayala Gala");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Option B");
    expect(html).toContain("₱650,000");
    expect(html).toContain('<span class="free">FREE</span>');
    expect(html).toMatch(/<img src="[^"]*pmcm-logo[^"]*\.png" alt="PMCM Events Management">/);
    expect(html).not.toContain("P.R.I.S.M. · PMCM Events Management");
  });
});

const conforme: PrismConformeDocument = {
  kind: "quotation", number: "CF-2026-0042", version: 1, issuedOn: "2026-12-08",
  client: { companyName: "HIMAP", contactName: "Anthony Torres", email: "anthony@himap.test" },
  event: { name: "HIMAP Year End Party", date: "2026-12-12", venue: "Manila Hotel", description: "Year end party for 300 guests" },
  proposal: { versionNumber: 2, option: "A" },
  scope: [{ letter: "A", category: "Lights and Sound", items: ["LED wall"], amount: 250000 }],
  notes: [], paymentTerms: [], subtotal: 250000, vatRate: 0, vatAmount: 0, total: 250000, payTo: [],
};

describe("the conforme the client signs", () => {
  it("is on the PMCM letterhead and names the approved option with the event, as the PDF does", () => {
    render(<ConformeDocument document={conforme} />);
    expect(screen.getByRole("img", { name: "PMCM Events Management" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "HIMAP Year End Party on December 12, 2026 · Option A" })).toBeTruthy();
    expect(screen.queryByText("Year end party for 300 guests")).toBeNull();
  });
});
