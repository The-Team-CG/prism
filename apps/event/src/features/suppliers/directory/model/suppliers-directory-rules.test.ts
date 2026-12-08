import { describe, expect, it } from "vitest";
import {
  isQuoteClosed,
  loggedQuoteInput,
  requestsAwaitingQuote,
  isQuoteRequestReady,
  isSupplierCreateDraftValid,
  normalizeSupplierName,
  quoteAcceptableRangeCopy,
  quoteSelectLabel,
  submittedBidCopy,
  supplierMatchesDirectoryFilters,
  toggleSupplierSelection,
  normalizeSupplierDirectoryQuery,
} from "./suppliers-directory-rules";

describe("suppliers-directory-rules", () => {
  it("normalizes names", () => {
    expect(normalizeSupplierName("  Acme   Lights ")).toBe("Acme Lights");
  });

  it("reads the directory filters from the URL, dropping malformed values to their defaults", () => {
    expect(normalizeSupplierDirectoryQuery(new URLSearchParams("q=  catering  &tier=tier_1"))).toMatchObject({ q: "catering", tier: "tier_1", page: 0, pageSize: 25 });
    expect(normalizeSupplierDirectoryQuery(new URLSearchParams("view=attention")).view).toBe("attention");
    expect(normalizeSupplierDirectoryQuery(new URLSearchParams("view=everything")).view).toBe("all");
    const malformed = normalizeSupplierDirectoryQuery(new URLSearchParams("categoryId=cat-tech&page=bad&rating=invalid"));
    expect(malformed).toMatchObject({ categoryId: "cat-tech", page: 0, rating: "all" });
  });

  it("validates create draft", () => {
    expect(isSupplierCreateDraftValid({ name: "Acme" })).toBe(true);
    expect(isSupplierCreateDraftValid({ name: "  " })).toBe(false);
  });

  it("toggles selection", () => {
    expect(toggleSupplierSelection(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleSupplierSelection(["a", "b"], "a")).toEqual(["b"]);
  });

  it("requires suppliers for quote request", () => {
    expect(isQuoteRequestReady({ supplierIds: [] })).toBe(false);
    expect(isQuoteRequestReady({ supplierIds: ["s1"] })).toBe(true);
  });

  it("filters the directory and maps quote copy", () => {
    const supplier = {
      name: "Acme Lights",
      categoryName: "Lighting",
      contactName: "Ada",
      email: "ada@acme.test",
      categoryId: "cat-1",
      tier: "tier_1",
      aggregateRating: 4.6,
    };
    expect(supplierMatchesDirectoryFilters(supplier, { query: "acme", categoryId: "all", tier: "all", rating: "4.5" })).toBe(true);
    expect(supplierMatchesDirectoryFilters(supplier, { query: "", categoryId: "cat-2", tier: "all", rating: "all" })).toBe(false);
    expect(quoteSelectLabel("selected")).toBe("Selected");
    expect(quoteSelectLabel("not_selected")).toBe("Closed");
    expect(isQuoteClosed("locked")).toBe(true);
    expect(submittedBidCopy(0)).toContain("side-by-side");
    expect(submittedBidCopy(1)).toContain("1 submitted bid ");
    expect(quoteAcceptableRangeCopy({ acceptableMin: 10, acceptableMax: 20 }, (amount) => String(amount))).toEqual({
      summary: "Acceptable range: 10 to 20",
      badge: "10 - 20",
    });
    expect(quoteAcceptableRangeCopy({ acceptableMin: 0, acceptableMax: 20 }, String).summary).toBe("Acceptable range not set");
  });
});

describe("quotes PMCM logs by hand", () => {
  const requests = [
    { id: "req_open", status: "open", supplierId: "sup_a", categoryId: "cat_av", supplierName: "Lights Co", category: "AV" },
    { id: "req_answered", status: "open", supplierName: "Sound Co", category: "AV" },
    { id: "req_closed", status: "closed", supplierName: "Old Co", category: "AV" },
  ];

  it("offers only open requests that have no quote yet", () => {
    expect(requestsAwaitingQuote(requests, [{ requestId: "req_answered" }, {}]).map((request) => request.id)).toEqual(["req_open"]);
  });

  it("ties the quote to its request and supplier, reads pesos and lists one inclusion per line", () => {
    expect(loggedQuoteInput(requests[0], { amount: "₱45,000", inclusions: "Two kiosks\n\n On-site tech ", paymentTerms: " 50% down ", notes: "" })).toEqual({
      requestId: "req_open", supplierId: "sup_a", categoryId: "cat_av", supplierName: "Lights Co",
      amount: 45000, inclusions: ["Two kiosks", "On-site tech"], paymentTerms: "50% down", notes: undefined, status: "received",
    });
    expect(loggedQuoteInput(requests[0], { amount: "about 40k", inclusions: "", paymentTerms: "", notes: "" }).amount).toBeNaN();
  });
});

