import { describe, expect, it } from "vitest";
import type { PrismSupplierPayableMilestone } from "@prism/types";
import { newPayoutReleases, payoutReceiptState, payoutRows, payoutStep, supplierBookings, supplierPaymentTotals, unscheduledBookings } from "./supplier-payments";

const TODAY = "2026-11-14";

function payable(overrides: Partial<PrismSupplierPayableMilestone>): PrismSupplierPayableMilestone {
  return {
    id: "p", eventId: "evt", requestId: "req", quoteId: "q", label: "Downpayment", amount: 100000, dueDate: "2026-12-30T08:00:00.000Z",
    status: "scheduled", amountReleased: 0, remainingBalance: 100000, history: [], createdAt: "2026-11-01T00:00:00.000Z", ...overrides,
  };
}

const release = (paymentDate: string, amount: number) => ({ id: paymentDate, milestoneId: "p", kind: "release" as const, amount, paymentDate, method: "Bank Transfer", referenceNumber: "", notes: null, reversesRecordId: null, recordedAt: paymentDate, receivedAt: null, officialReceipt: null });

describe("supplier payments", () => {
  it("says where each transfer stands on the supplier's side: to confirm, confirmed, confirmed with a receipt, or reversed by PMCM", () => {
    const sent = release("2026-11-01", 50000);
    const confirmed = { ...release("2026-11-02", 30000), receivedAt: "2026-11-03T01:00:00.000Z" };
    const withReceipt = { ...confirmed, id: "r3", officialReceipt: { objectId: "obj", fileName: "OR-1.pdf" } };
    const undone = release("2026-11-04", 20000);
    const reversal = { ...release("2026-11-05", 20000), kind: "reversal" as const, reversesRecordId: undone.id };
    const history = [sent, confirmed, withReceipt, undone, reversal];

    expect([sent, confirmed, withReceipt, undone].map((record) => payoutReceiptState(record, history))).toEqual(["unconfirmed", "confirmed", "with-receipt", "reversed"]);
  });

  it.each([
    ["paid out", payable({ amountReleased: 100000, remainingBalance: 0, history: [release("2026-11-01T08:00:00.000Z", 100000)] }), "paid", "Paid Nov 1, 2026"],
    ["late", payable({ dueDate: "2026-11-09T08:00:00.000Z" }), "overdue", "Due Nov 9, 2026 · 5 days late"],
    ["due within a week", payable({ dueDate: "2026-11-16T08:00:00.000Z", amountReleased: 50000, remainingBalance: 50000 }), "due-soon", "Due Nov 16, 2026 · in 2 days"],
    ["later", payable({}), "upcoming", "Due Dec 30, 2026"],
  ])("reads a payout that is %s", (_name, item, state, when) => {
    expect(payoutStep(item, TODAY)).toMatchObject({ state, when });
  });

  it("adds up what was paid, what is still to come, what is late, and names the next payment", () => {
    const totals = supplierPaymentTotals([
      payable({ id: "a", amountReleased: 242500, remainingBalance: 0, amount: 242500 }),
      payable({ id: "b", dueDate: "2026-11-09T08:00:00.000Z", amount: 90000, remainingBalance: 90000 }),
      payable({ id: "c", label: "Second payment", dueDate: "2026-11-16T08:00:00.000Z", amount: 145500, amountReleased: 50000, remainingBalance: 95500 }),
    ], TODAY);

    expect(totals).toMatchObject({ paid: 292500, toCome: 185500, late: 90000 });
    expect(totals.next?.id).toBe("c");
  });

  it("names each booking by its event, and lists a won booking whose schedule PMCM has not set yet", () => {
    const bookings = supplierBookings({
      payables: [payable({ requestId: "req_1" })],
      selectedQuotes: [{ id: "q1", requestId: "req_1", amount: 485000, paymentTerms: "50/30/20" }, { id: "q2", requestId: "req_2", amount: 90000, paymentTerms: "" }] as never,
      quoteRequests: [{ id: "req_1", category: "Registration" }, { id: "req_2", category: "Florals" }] as never,
      readinessBoard: { items: [{ requestId: "req_1", eventName: "Operations Booking" }] } as never,
    });

    expect(bookings.map((booking) => [booking.eventName, booking.contract, booking.payables.length])).toEqual([["Operations Booking", 485000, 1], ["Florals", 90000, 0]]);
  });

  it("counts what was agreed on bookings without a schedule as still to come, so the total is never ₱0 while money is owed", () => {
    const bookings = supplierBookings({
      payables: [payable({ requestId: "req_1", remainingBalance: 100000 })],
      selectedQuotes: [{ id: "q1", requestId: "req_1", amount: 100000 }, { id: "q2", requestId: "req_2", amount: 485000 }, { id: "q3", requestId: "req_3", amount: 180000 }] as never,
      quoteRequests: [] as never,
      readinessBoard: null,
    });
    const waiting = unscheduledBookings(bookings);
    expect(waiting.bookings.map((booking) => booking.requestId)).toEqual(["req_2", "req_3"]);
    expect(waiting.agreed).toBe(665000);
    expect(supplierPaymentTotals(bookings.flatMap((booking) => booking.payables), TODAY, waiting.agreed)).toMatchObject({ toCome: 765000, unscheduled: 665000 });
  });

  it("counts the part of a contract its schedule does not cover yet as still to come", () => {
    const bookings = supplierBookings({
      payables: [payable({ requestId: "req_1", amount: 100000, remainingBalance: 100000 })],
      selectedQuotes: [{ id: "q1", requestId: "req_1", amount: 485000 }] as never,
      quoteRequests: [] as never,
      readinessBoard: null,
    });
    const waiting = unscheduledBookings(bookings);
    expect(waiting.bookings.map((booking) => [booking.requestId, booking.unscheduled])).toEqual([["req_1", 385000]]);
    expect(supplierPaymentTotals(bookings.flatMap((booking) => booking.payables), TODAY, waiting.agreed)).toMatchObject({ toCome: 485000, unscheduled: 385000 });
  });

  it("leaves out a booking PMCM withdrew the supplier from, keeping only payouts already scheduled for it", () => {
    const unpaid = supplierBookings({
      payables: [],
      selectedQuotes: [{ id: "q1", requestId: "req_1", amount: 100000 }] as never,
      quoteRequests: [{ id: "req_1", category: "Florals", assignmentStatus: "withdrawn" }] as never,
      readinessBoard: null,
    });
    expect(unpaid).toEqual([]);

    const partlyPaid = supplierBookings({
      payables: [payable({ requestId: "req_1", amount: 30000, amountReleased: 30000, remainingBalance: 0 })],
      selectedQuotes: [{ id: "q1", requestId: "req_1", amount: 100000 }] as never,
      quoteRequests: [{ id: "req_1", category: "Florals", assignmentStatus: "withdrawn" }] as never,
      readinessBoard: null,
    });
    expect(unscheduledBookings(partlyPaid).agreed).toBe(0);
    expect(partlyPaid[0]?.payables).toHaveLength(1);
  });

  it("marks payouts sent since the last visit as new, and without a visit only those from the last two weeks", () => {
    const sent = (id: string, recordedAt: string) => ({ ...release(recordedAt, 1000), id, recordedAt });
    const payables = [payable({ history: [sent("old", "2026-10-01T00:00:00.000Z"), sent("recent", "2026-11-12T00:00:00.000Z"), { ...sent("undo", "2026-11-13T00:00:00.000Z"), kind: "reversal" as const }] })];
    const now = new Date("2026-11-14T00:00:00.000Z");

    expect([...newPayoutReleases(payables, "2026-11-10T00:00:00.000Z", now)]).toEqual(["recent"]);
    expect([...newPayoutReleases(payables, null, now)]).toEqual(["recent"]);
    expect(newPayoutReleases(payables, "2026-11-13T00:00:00.000Z", now).size).toBe(0);
  });

  it("gives each scheduled booking one row: the late money first, then what is next, and the one thing to do", () => {
    const booking = (requestId: string, eventName: string, payables: PrismSupplierPayableMilestone[]) => ({ requestId, eventName, category: null, contract: null, terms: "", payables, unscheduled: 0 });
    const rows = payoutRows([
      booking("paidup", "Paid up", [payable({ id: "p1", requestId: "paidup", amountReleased: 100000, remainingBalance: 0, history: [{ ...release("2026-10-01", 100000), receivedAt: "2026-10-02", officialReceipt: { objectId: "o", fileName: "OR.pdf" } }] })]),
      booking("next", "Next", [payable({ id: "p2", requestId: "next", dueDate: "2026-11-20T08:00:00.000Z", amountReleased: 50000, remainingBalance: 50000, history: [release("2026-11-01", 50000)] })]),
      booking("late", "Late", [payable({ id: "p3", requestId: "late", dueDate: "2026-11-01T08:00:00.000Z" }), payable({ id: "p4", requestId: "late", dueDate: "2026-11-10T08:00:00.000Z", amount: 50000, remainingBalance: 50000 })]),
      booking("none", "No schedule", []),
    ], TODAY);
    expect(rows.map((row) => row.booking.eventName)).toEqual(["Late", "Next", "Paid up"]);
    // Every late payout counts together, dated from the first one missed, and the row asks PMCM about it.
    expect(rows[0]).toMatchObject({ next: { amount: 150000, daysLate: 13 }, action: { kind: "ask" } });
    // A transfer PMCM sent but the supplier has not confirmed comes before anything else.
    expect(rows[1]).toMatchObject({ paid: 50000, total: 100000, next: { amount: 50000, daysLate: 0 }, action: { kind: "confirm" } });
    expect(rows[2]).toMatchObject({ next: null, action: null });
  });
});
