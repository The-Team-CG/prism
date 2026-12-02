import { describe, expect, it } from "vitest";
import type { PrismIssuedProposalSummary } from "@prism/types";
import { proposalDeckSlides } from "./proposal-deck";

const proposal: PrismIssuedProposalSummary = {
  id: "p1", eventId: "e1", versionNumber: 2, title: "Acme Gala proposal", summary: "Evening gala for 200.\n\nStage, AV and styling.",
  totalAmount: 900000, alternativeTotalAmount: 1200000, revisionNote: "", issuedAt: "2026-11-10T00:00:00.000Z", clientStatus: "pending",
  decider: { name: "Acme contact", isYou: false },
  packages: [
    { total: 900000, categories: [{ category: "Venue", subtotal: 600000, items: [{ description: "Ballroom", quantity: 1 }] }, { category: "Styling", subtotal: 300000, items: [{ description: "Stage backdrop", quantity: 1 }] }] },
    { total: 1200000, categories: [{ category: "Venue", subtotal: 1200000, items: [{ description: "Garden pavilion", quantity: 1 }] }] },
  ],
};

describe("FR-59 PowerPoint export", () => {
  it("lays the issued proposal out as title, overview, each package by category, and next steps", () => {
    const slides = proposalDeckSlides(proposal);
    expect(slides.map((slide) => slide.title)).toEqual(["Acme Gala proposal", "Overview", "Overview (continued)", "Option A", "Option B", "Next steps"]);
    expect(slides[3]!.body).toEqual(["Venue: PHP 600,000", "Styling: PHP 300,000", "Total: PHP 900,000"]);
    const single = proposalDeckSlides({ ...proposal, alternativeTotalAmount: null, summary: "", packages: proposal.packages.slice(0, 1) });
    expect(single.map((slide) => slide.title)).toEqual(["Acme Gala proposal", "What's included", "Next steps"]);
  });
});
