import { describe, expect, it } from "vitest";
import { inquiryChecks, inquiryClientNotes, inquiryOriginals, inquiryReplyBy, telHref } from "./inquiry-review-rules";

const now = new Date("2026-12-08T10:00:00+08:00");
const complete = { eventDate: "2027-03-14", phone: "0917 123 4567", expectedGuests: 200, budgetRange: "PHP 500k-1M", venueCity: "Makati", venueStatus: "Shortlisted" };

describe("inquiry review rules", () => {
  it("sets the reply-by time from how soon the client asked for a reply, only while the inquiry is new", () => {
    const received = "2026-12-08T01:00:00.000Z";
    expect(inquiryReplyBy({ status: "new", createdAt: received, replyPriority: "Urgent" }, now)).toEqual({ dueAt: new Date("2026-12-08T05:00:00.000Z"), overdue: false, priority: "Urgent" });
    expect(inquiryReplyBy({ status: "new", createdAt: received, replyPriority: null }, new Date("2026-12-10T00:00:00.000Z"))).toMatchObject({ priority: "Standard", overdue: true });
    expect(inquiryReplyBy({ status: "accepted", createdAt: received, replyPriority: "Urgent" }, now)).toBeNull();
  });

  it.each([
    { label: "a far-off year", changes: { eventDate: "2051-03-14" }, expected: ["The event is 24 years away. Check the year with the client."] },
    { label: "a date within two weeks", changes: { eventDate: "2026-12-10" }, expected: ["The event is in 2 days. Confirm PMCM can still deliver."] },
    { label: "missing answers", changes: { phone: null, budgetRange: "TBD / Flexible", venueCity: null }, expected: ["The client did not give a phone number, a budget or a venue or city."] },
    { label: "a complete, plausible inquiry", changes: {}, expected: [] },
  ])("flags $label before PMCM replies", ({ changes, expected }) => {
    expect(inquiryChecks({ ...complete, ...changes }, now)).toEqual(expected);
  });

  it("shows only the client's own words, also for inquiries sent before the answers had their own fields", () => {
    expect(inquiryClientNotes("Phone: 0917\nExpected guests: 200\n\nClient notes:\nNeed a stage")).toBe("Need a stage");
    expect(inquiryClientNotes("Phone: 0917\n\nClient notes:\nNo additional notes provided.")).toBe("");
    expect(inquiryClientNotes("  Need a stage ")).toBe("Need a stage");
  });

  it("keeps the value the client first sent for each corrected detail", () => {
    const change = (id: string, field: "eventDate" | "phone", fromValue: string, changedAt: string) => ({ id, inquiryId: "inq_1", field, fromValue, toValue: "x", reason: "r", changedBy: "Mara", changedAt });
    expect(inquiryOriginals([
      change("c3", "eventDate", "2026-03-15", "2026-12-08T03:00:00.000Z"),
      change("c1", "eventDate", "2051-03-14", "2026-12-08T01:00:00.000Z"),
      change("c2", "phone", "", "2026-12-08T02:00:00.000Z"),
    ])).toEqual({ eventDate: "2051-03-14", phone: "" });
  });

  it("dials the phone number without its spacing", () => {
    expect(telHref("+63 917 123-4567")).toBe("tel:+639171234567");
  });
});
