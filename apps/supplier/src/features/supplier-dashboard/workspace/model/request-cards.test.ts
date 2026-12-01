import { describe, expect, it } from "vitest";
import type { PrismSupplierReadinessItem } from "@prism/types";
import { orderRequestCards, requestCardFacts } from "./request-cards";
import type { PrismSupplierQuote, PrismSupplierQuoteRequest } from "./supplier-workspace-types";

const NOW = new Date("2026-11-20T04:00:00.000Z");

const request = (id: string, over: Partial<PrismSupplierQuoteRequest> = {}) => ({
  id, eventId: `evt_${id}`, supplierName: "XPERTO", category: "Digital Registration", message: "",
  confidentialBid: false, status: "submitted", createdAt: "2026-11-01T00:00:00.000Z", dueDate: "2026-11-28T09:00:00.000Z", ...over,
}) as PrismSupplierQuoteRequest;
const quote = (over: Partial<PrismSupplierQuote> = {}) => ({
  id: "q", eventId: "evt", requestId: "r", supplierName: "XPERTO", category: "Digital Registration", amount: 420000, inclusions: [],
  paymentTerms: "", notes: "", outsideAcceptableRange: false, status: "submitted", revisionNumber: 1, createdAt: "2026-11-10T00:00:00.000Z", ...over,
}) as PrismSupplierQuote;
const readiness = (id: string, over: Partial<PrismSupplierReadinessItem> = {}) => ({ requestId: id, eventName: `Event ${id}`, eventDate: "2026-12-18", ...over }) as PrismSupplierReadinessItem;

describe("request cards", () => {
  it("asks the supplier to price a request with no quote, counting down to the deadline", () => {
    const card = requestCardFacts(request("a"), undefined, readiness("a"), NOW);
    expect(card).toMatchObject({ stage: "to-quote", eventName: "Event a", action: "Prepare quote", deadline: { label: "Due in 8 days", tone: "later" } });
  });

  it("marks a deadline within three days, and one that has passed", () => {
    expect(requestCardFacts(request("a", { dueDate: "2026-11-22T09:00:00.000Z" }), undefined, undefined, NOW).deadline).toMatchObject({ label: "Due in 2 days", tone: "soon" });
    expect(requestCardFacts(request("a", { dueDate: "2026-11-18T09:00:00.000Z" }), undefined, undefined, NOW).deadline).toMatchObject({ label: "Overdue 2 days", tone: "overdue" });
  });

  it("keeps a date-only deadline open through the end of its day in Manila", () => {
    // The API sends the due date as a calendar day; at noon on it in Manila the quote is still due today.
    const noonOnDueDay = new Date("2026-11-20T04:00:00.000Z");
    expect(requestCardFacts(request("a", { dueDate: "2026-11-20" }), undefined, undefined, noonOnDueDay).deadline).toMatchObject({ label: "Due today", tone: "soon" });
    expect(requestCardFacts(request("a", { dueDate: "2026-11-20" }), quote(), undefined, noonOnDueDay).canRevise).toBe(true);
    const nextMorning = new Date("2026-11-20T17:00:00.000Z");
    expect(requestCardFacts(request("a", { dueDate: "2026-11-20" }), undefined, undefined, nextMorning).deadline).toMatchObject({ label: "Overdue 1 day", tone: "overdue" });
    expect(requestCardFacts(request("a", { dueDate: "2026-11-20" }), quote(), undefined, nextMorning)).toMatchObject({ canRevise: false, action: "View quote" });
  });

  it("lets the supplier update a sent quote as often as they like until the deadline, then waits for PMCM", () => {
    expect(requestCardFacts(request("a"), quote({ revisionNumber: 3 }), undefined, NOW)).toMatchObject({
      stage: "sent", canRevise: true, action: "Update quote", status: { title: "You can update it until the deadline" }, deadline: { label: "Due in 8 days" },
    });
    expect(requestCardFacts(request("a", { dueDate: "2026-11-18" }), quote(), undefined, NOW)).toMatchObject({
      stage: "sent", canRevise: false, action: "View quote", status: { title: "PMCM is comparing quotes" }, deadline: null,
    });
  });

  it("puts PMCM's ask for a revised quote back on the supplier's list, counting down to the ask's due date", () => {
    const asked = request("a", { status: "revision_requested", dueDate: "2026-11-18", revisionNote: "Drop the LED wall.", revisionDueAt: "2026-11-22T15:59:59.999Z" });
    expect(requestCardFacts(asked, quote(), undefined, NOW)).toMatchObject({
      stage: "to-quote", asked: true, canRevise: true, action: "Revise quote",
      status: { owner: "PMCM asked for a revised quote" }, deadline: { label: "Due in 2 days", tone: "soon" },
    });
    // Unanswered past its due date, the ask lapses and the quote stands.
    const lapsed = { ...asked, revisionDueAt: "2026-11-19T15:59:59.999Z" };
    expect(requestCardFacts(lapsed, quote(), undefined, NOW)).toMatchObject({ stage: "sent", asked: false, canRevise: false });
  });

  it("closes a request PMCM did not select or that expired, with no deadline left to show", () => {
    const notSelected = requestCardFacts(request("a"), quote({ status: "not_selected" }), undefined, NOW);
    expect(notSelected).toMatchObject({ stage: "closed", deadline: null, status: { title: "Not selected" } });
    expect(requestCardFacts(request("b", { status: "expired" }), undefined, undefined, NOW).status.title).toBe("Deadline passed without a quote");
  });

  it("names a confidential bid without leaking an event name it does not have", () => {
    expect(requestCardFacts(request("a", { confidentialBid: true }), undefined, undefined, NOW).eventName).toBe("Confidential event");
  });

  it("orders requests to price and quotes with PMCM by deadline, and closed ones newest first", () => {
    const cards = [
      requestCardFacts(request("late", { dueDate: "2026-12-20T00:00:00.000Z" }), undefined, undefined, NOW),
      requestCardFacts(request("soon", { dueDate: "2026-11-21T00:00:00.000Z" }), undefined, undefined, NOW),
      requestCardFacts(request("old", { status: "closed", dueDate: "2026-10-01T00:00:00.000Z" }), undefined, undefined, NOW),
      requestCardFacts(request("recent", { status: "closed", dueDate: "2026-11-01T00:00:00.000Z" }), undefined, undefined, NOW),
    ];
    const groups = orderRequestCards(cards);
    expect(groups["to-quote"].map((card) => card.request.id)).toEqual(["soon", "late"]);
    expect(groups.closed.map((card) => card.request.id)).toEqual(["recent", "old"]);
  });
});
