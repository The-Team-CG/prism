import { describe, expect, it } from "vitest";
import { buildConformeQuotation } from "./conforme-quotation.js";
import type { PrismConformeQuotationSource } from "./schemas/conforme-document.js";

const source: PrismConformeQuotationSource = {
  number: "CF-2026-1A2B3C",
  version: 1,
  issuedOn: "2026-11-23",
  client: { companyName: "HIMAP", contactName: "JL Botor", email: "jl@himap.test" },
  event: { name: "HIMAP Year End Party", date: "2026-12-10", venue: "Shangri-La BGC" },
  proposal: { versionNumber: 2, title: "Event management and equipment rental", option: "B" },
  categories: [
    { category: "Event Management", subtotal: 67_000, items: [{ description: "Onsite crew", quantity: 10 }] },
    { category: "Equipment Rental", subtotal: 63_001, items: [{ description: "LED wall", quantity: 1 }] },
    { category: "Hosting", subtotal: 0, items: [{ description: "Game master", quantity: 1 }] },
  ],
  payTo: [{ label: "BDO", details: "00 143 802 4101" }],
};

describe("buildConformeQuotation", () => {
  it("letters the scope, prices it with VAT and splits the payment around the event date", () => {
    const quotation = buildConformeQuotation(source, { vatEnabled: true, notes: ["  Crew meals by the client  ", " "] });

    expect(quotation.scope.map((line) => [line.letter, line.amount, line.items])).toEqual([
      ["A", 67_000, ["Onsite crew (10)"]],
      ["B", 63_001, ["LED wall"]],
      ["C", 0, ["Game master"]],
    ]);
    expect(quotation.notes).toEqual(["Crew meals by the client"]);
    expect([quotation.subtotal, quotation.vatAmount, quotation.total]).toEqual([130_001, 15_600, 145_601]);
    expect(quotation.paymentTerms.map((term) => [term.dueOn, term.amount])).toEqual([[null, 72_801], ["2026-12-03", 72_800]]);
    expect(quotation.event.description).toBe("Event management and equipment rental for HIMAP Year End Party at Shangri-La BGC");
  });

  it("leaves VAT out when PMCM turns it off", () => {
    const quotation = buildConformeQuotation(source, { vatEnabled: false, notes: [] });
    expect([quotation.vatRate, quotation.vatAmount, quotation.total]).toEqual([0, 0, 130_001]);
  });
});
