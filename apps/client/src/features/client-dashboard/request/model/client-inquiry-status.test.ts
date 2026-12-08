import { describe, expect, it } from "vitest";
import type { PrismClientInquiry } from "@prism/types";
import { clientInquiryStatus } from "./client-inquiry-status";

const inquiry = (overrides: Partial<PrismClientInquiry>): PrismClientInquiry => ({
  id: "inq_1", eventName: "Sales Kickoff", eventDate: "2027-03-01", sentAt: "2026-12-08T09:00:00.000Z",
  state: "waiting", decidedAt: null, declineNote: null, eventId: null, ...overrides,
});

describe("clientInquiryStatus", () => {
  it("tells the client where each request stands and links only an accepted one to its event", () => {
    expect(clientInquiryStatus(inquiry({}))).toMatchObject({ label: "Waiting for PMCM", tone: "waiting", eventHref: null });
    expect(clientInquiryStatus(inquiry({ state: "accepted", decidedAt: "2026-12-09T02:00:00.000Z", eventId: "evt 1" }))).toMatchObject({
      label: "Accepted", tone: "accepted", detail: "Open the event to see what's next.", eventHref: "/dashboard/events/evt%201",
    });
    expect(clientInquiryStatus(inquiry({ state: "accepted", eventId: null }))).toMatchObject({ detail: "PMCM is setting up your event.", eventHref: null });
  });

  it("shows PMCM's disclosed reason when a request is not accepted, and a plain line otherwise", () => {
    const declined = clientInquiryStatus(inquiry({ state: "not_accepted", decidedAt: "2026-12-09T02:00:00.000Z", declineNote: "We're not available on your requested date." }));
    expect(declined).toMatchObject({ tone: "closed", detail: "We're not available on your requested date.", eventHref: null });
    expect(declined.label).toMatch(/^Not accepted · /);
    expect(clientInquiryStatus(inquiry({ state: "not_accepted" }))).toMatchObject({ label: "Not accepted", detail: "PMCM can't take on this event." });
  });
});
