import { describe, expect, it } from "vitest";
import type { PrismSupplierPayableMilestone } from "@prism/types";
import { supplierBookingJourney } from "./booking-journey";
import type { PrismSupplierQuoteRequest } from "./supplier-workspace-types";

const request = (patch: Partial<PrismSupplierQuoteRequest>): PrismSupplierQuoteRequest =>
  ({ id: "rq", eventId: "evt", supplierName: "Torres", category: "Lights and Sound", message: "", confidentialBid: false, status: "selected", createdAt: "2026-09-01T00:00:00Z", ...patch });
const payable = (amount: number, released: number) =>
  ({ id: `p${amount}${released}`, eventId: "evt", requestId: "rq", quoteId: "q", label: "Balance", amount, dueDate: "2026-12-18", status: "scheduled", amountReleased: released, remainingBalance: amount - released, history: [], createdAt: "2026-10-01T00:00:00Z" }) as PrismSupplierPayableMilestone;
const shape = (steps: ReturnType<typeof supplierBookingJourney>) => steps.map((step) => `${step.label}:${step.state}${step.note ? `(${step.note})` : ""}`);

describe("supplierBookingJourney", () => {
  it("walks a booking from the quote to being paid, current at the first unfinished step", () => {
    const ready = request({ assignmentStatus: "confirmed", assignmentConfirmedAt: "2026-10-05T02:00:00Z", contractReviewStatus: "accepted" });
    expect(shape(supplierBookingJourney({ request: ready, quotedAt: "2026-09-18T02:00:00Z", eventDate: "2026-12-11", payables: [payable(78000, 78000), payable(78000, 0)], todayKey: "2026-12-02" }))).toEqual([
      "Quote:done(Sep 18)", "Selected:done(By PMCM)", "Confirmed:done(Oct 5)", "Contract:done(Accepted)", "Ready:current", "Event day:next(Dec 11)", "Paid:next(₱78,000 left)",
    ]);
  });

  it("waits on the client's conforme before the supplier confirms, and finishes once everything is paid after the event", () => {
    const waiting = supplierBookingJourney({ request: request({ assignmentStatus: "awaiting_conforme" }), quotedAt: null, eventDate: "2027-01-26", payables: [], todayKey: "2026-12-02" });
    expect(shape(waiting).slice(2, 3)).toEqual(["Confirmed:current(After the client signs)"]);
    expect(shape(waiting).at(-1)).toBe("Paid:next(No schedule yet)");

    // A contract sent for review is the supplier's part done; the next step is getting ready.
    const sent = supplierBookingJourney({ request: request({ assignmentStatus: "confirmed", contractReviewStatus: "submitted" }), quotedAt: null, eventDate: "2027-01-08", payables: [], todayKey: "2026-12-02" });
    expect(shape(sent).slice(3, 5)).toEqual(["Contract:done(With PMCM)", "Ready:current"]);

    const finished = request({ assignmentStatus: "confirmed", contractReviewStatus: "accepted", readinessStatus: "confirmed", eventDayStatus: "done_leaving" });
    expect(supplierBookingJourney({ request: finished, quotedAt: null, eventDate: "2026-10-28", payables: [payable(184000, 184000)], todayKey: "2026-12-02" }).every((step) => step.state === "done")).toBe(true);
  });

  it("fills the current step's bar: getting ready by steps done, the event day by onsite updates, being paid by money released", () => {
    const current = (steps: ReturnType<typeof supplierBookingJourney>) => steps.find((step) => step.state === "current");
    const confirmed = { assignmentStatus: "confirmed", contractReviewStatus: "accepted" as const };
    expect(current(supplierBookingJourney({ request: request(confirmed), quotedAt: null, eventDate: "2026-12-11", payables: [], todayKey: "2026-12-02", readiness: { done: 2, total: 3 } }))).toMatchObject({ id: "ready", progress: 2 / 3 });
    const onsite = request({ ...confirmed, readinessStatus: "confirmed", eventDayStatus: "arrived" });
    expect(current(supplierBookingJourney({ request: onsite, quotedAt: null, eventDate: "2026-12-02", payables: [], todayKey: "2026-12-02" }))).toMatchObject({ id: "event", progress: 1 / 3 });
    const after = request({ ...confirmed, readinessStatus: "confirmed", eventDayStatus: "done_leaving" });
    expect(current(supplierBookingJourney({ request: after, quotedAt: null, eventDate: "2026-12-02", payables: [payable(78000, 78000), payable(78000, 0)], todayKey: "2026-12-05" }))).toMatchObject({ id: "paid", progress: 0.5 });
  });
});
