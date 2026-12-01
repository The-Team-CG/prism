import { describe, expect, it } from "vitest";
import { manilaDayEnd, supplierFacingAssignmentStatus, supplierQuoteWindow } from "./supplier-quote-revisions.js";

const now = new Date("2026-11-20T12:00:00+08:00");

describe("supplierQuoteWindow", () => {
  it("is open until the end of the deadline day in Manila, then closed", () => {
    expect(supplierQuoteWindow({ status: "submitted", dueDate: "2026-11-20" }, now)).toBe("open");
    expect(supplierQuoteWindow({ status: "submitted", dueDate: "2026-11-20" }, new Date("2026-11-21T00:00:01+08:00"))).toBe("closed");
    expect(supplierQuoteWindow({ status: "open", dueDate: null }, now)).toBe("open");
  });

  it("opens again after the deadline only while PMCM's ask is open", () => {
    const asked = { status: "revision_requested", dueDate: "2026-11-10", revisionDueAt: "2026-11-22T15:59:59.999Z" };
    expect(supplierQuoteWindow(asked, now)).toBe("asked");
    expect(supplierQuoteWindow({ ...asked, revisionDueAt: "2026-11-19T15:59:59.999Z" }, now)).toBe("closed");
  });

  it("is closed for a decided request or quote, whatever the dates", () => {
    expect(supplierQuoteWindow({ status: "selected", dueDate: "2026-12-01" }, now)).toBe("closed");
    expect(supplierQuoteWindow({ status: "submitted", dueDate: "2026-12-01", quoteStatus: "not_selected" }, now)).toBe("closed");
    expect(supplierQuoteWindow({ status: "revision_requested", revisionDueAt: "2026-12-01T00:00:00Z", quoteStatus: "selected" }, now)).toBe("closed");
  });

  it("reads a deadline as the end of that Philippine day, however the date was stored", () => {
    expect(manilaDayEnd("2026-11-12").toISOString()).toBe("2026-11-12T15:59:59.999Z");
    expect(manilaDayEnd(new Date("2026-11-11T16:00:00.000Z")).toISOString()).toBe("2026-11-12T15:59:59.999Z");
  });
});

describe("supplierFacingAssignmentStatus", () => {
  it("asks a selected supplier to confirm only once the client signs the conforme", () => {
    const selected = { status: "selected", assignmentStatus: "pending_confirmation" };
    expect(supplierFacingAssignmentStatus(selected, "limited")).toBe("awaiting_conforme");
    expect(supplierFacingAssignmentStatus(selected, "unlocked")).toBe("pending_confirmation");
    expect(supplierFacingAssignmentStatus({ status: "selected", assignmentStatus: "confirmed" }, "limited")).toBe("confirmed");
    expect(supplierFacingAssignmentStatus({ status: "submitted", assignmentStatus: "pending_confirmation" }, "limited")).toBe("pending_confirmation");
  });
});
