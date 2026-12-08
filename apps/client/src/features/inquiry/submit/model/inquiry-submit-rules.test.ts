import { describe, expect, it } from "vitest";
import {
  applyInquiryPrefill,
  buildInquiryPayload,
  canAdvanceInquiryStep,
  chooseInquiryVenueArea,
  chooseInquiryVenueCity,
  formatInquiryPhone,
  inquiryCitySuggestions,
  inquiryMinDate,
  isInquiryStepValid,
  mapInquirySubmitError,
  missingInquiryFields,
  nextInquiryStep,
  previousInquiryStep,
} from "./inquiry-submit-rules";
import { INITIAL_INQUIRY_FORM, type InquiryForm } from "./inquiry-submit-types";

function form(overrides: Partial<InquiryForm> = {}): InquiryForm {
  return { ...INITIAL_INQUIRY_FORM, ...overrides };
}

describe("inquiry-submit-rules", () => {
  it("validates contact step fields", () => {
    expect(isInquiryStepValid(form(), 2)).toBe(false);
    expect(
      isInquiryStepValid(
        form({
          clientName: "Ana",
          email: "ana@test.com",
          phoneNumber: "0917",
          clientType: "Corporate",
          source: "PMCM Facebook",
        }),
        2,
      ),
    ).toBe(true);
  });

  it("validates event details step", () => {
    const base = form({
      eventName: "Summit",
      eventType: "Conference",
      eventDate: "2026-08-01",
      expectedGuests: "150",
    });
    expect(isInquiryStepValid(base, 0)).toBe(true);
    expect(isInquiryStepValid(form({ eventName: "Summit" }), 0)).toBe(false);
  });

  it("requires privacy consent on confirm step", () => {
    expect(isInquiryStepValid(form({ privacyConsentAccepted: false }), 3)).toBe(false);
    expect(isInquiryStepValid(form({ privacyConsentAccepted: true }), 3)).toBe(true);
  });

  it("advances and retreats wizard steps within bounds", () => {
    expect(canAdvanceInquiryStep(form({ clientName: "A", email: "a@b.c", phoneNumber: "1", clientType: "Corporate", source: "PMCM Facebook" }), 2)).toBe(true);
    expect(canAdvanceInquiryStep(form({ privacyConsentAccepted: true }), 3)).toBe(false);
    expect(nextInquiryStep(0)).toBe(1);
    expect(nextInquiryStep(3)).toBe(3);
    expect(previousInquiryStep(2)).toBe(1);
    expect(previousInquiryStep(0)).toBe(0);
  });

  it("sends each answer as its own field and keeps the message to the client's own notes", () => {
    const payload = buildInquiryPayload(
      form({
        clientName: "  Ana Reyes ",
        email: " ana@ayala.test ",
        phoneNumber: "0917",
        clientType: "Corporate",
        eventName: "Leadership Summit",
        eventType: "Conference",
        eventDate: "2026-08-01",
        expectedGuests: "200",
        venueArea: "Out of town",
        venueCity: "Tagaytay",
        venueStatus: "Shortlisted",
        dateFlexibility: "Fixed date",
        budgetRange: "PHP 500k-1M",
        inquiryPriority: "Urgent",
        source: "PMCM Facebook",
        message: " Need staging ",
        privacyConsentAccepted: true,
      }),
    );
    expect(payload.clientName).toBe("Ana Reyes");
    expect(payload.email).toBe("ana@ayala.test");
    expect(payload.eventDate).toBe("2026-08-01");
    expect(payload).toMatchObject({
      message: "Need staging",
      phone: "0917",
      expectedGuests: 200,
      venueArea: "Out of town",
      venueCity: "Tagaytay",
      venueStatus: "Shortlisted",
      dateFlexibility: "Fixed date",
      budgetRange: "PHP 500k-1M",
      replyPriority: "Urgent",
    });
    expect(payload.privacyConsentAccepted).toBe(true);
    expect(payload.seatingArrangement).toBeUndefined();
    expect(payload.stagePosition).toBeUndefined();
    expect(payload.setupNotes).toBeUndefined();
  });

  it("narrows city suggestions to the chosen venue area and keeps the area and city consistent", () => {
    expect(inquiryCitySuggestions("", "")).toEqual(expect.arrayContaining(["Makati", "Tagaytay"]));
    expect(inquiryCitySuggestions("Metro Manila", "")).toContain("Makati");
    expect(inquiryCitySuggestions("Metro Manila", "")).not.toContain("Tagaytay");
    expect(inquiryCitySuggestions("Out of town", "CE")).toEqual(["Cebu City"]);
    expect(inquiryCitySuggestions("Out of town", "maka")).toEqual(["Makati"]);
    expect(inquiryCitySuggestions("Out of town", "city")).toEqual(["Cebu City", "Iloilo City", "Davao City", "Quezon City"]);

    const none = { venueArea: "", venueCity: "" };
    expect(chooseInquiryVenueCity(none, "Tagaytay")).toEqual({ venueArea: "Out of town", venueCity: "Tagaytay" });
    expect(chooseInquiryVenueCity({ venueArea: "Metro Manila", venueCity: "" }, "Manila Hotel")).toEqual({ venueArea: "Metro Manila", venueCity: "Manila Hotel" });
    expect(chooseInquiryVenueArea({ venueArea: "Metro Manila", venueCity: "Makati" }, "Out of town")).toEqual({ venueArea: "Out of town", venueCity: "" });
    expect(chooseInquiryVenueArea({ venueArea: "", venueCity: "Manila Hotel" }, "Out of town")).toEqual({ venueArea: "Out of town", venueCity: "Manila Hotel" });
  });

  it("sends the optional spatial preference as typed, and omits it when the client skips it", () => {
    const base = { clientName: "Ana", email: "ana@test.com", clientType: "Individual", eventName: "Night", eventType: "Gala", eventDate: "2026-08-01", expectedGuests: "80", source: "PMCM Facebook", privacyConsentAccepted: true };
    const payload = buildInquiryPayload(form({ ...base, seatingArrangement: "Banquet rounds", stagePosition: "Centre", setupNotes: "  Dance floor by the stage  " }));
    expect(payload).toMatchObject({ seatingArrangement: "Banquet rounds", stagePosition: "Centre", setupNotes: "Dance floor by the stage" });
  });

  it("requires and sends the client's own words when they pick Other", () => {
    const event = form({ eventName: "Night", eventType: "Other", eventDate: "2026-08-01", expectedGuests: "80" });
    expect(isInquiryStepValid(event, 0)).toBe(false);
    expect(missingInquiryFields(event, 0)).toEqual(["what kind of event it is"]);
    expect(isInquiryStepValid({ ...event, eventTypeOther: "Awards night" }, 0)).toBe(true);

    const payload = buildInquiryPayload(
      form({
        clientName: "Ana",
        email: "ana@test.com",
        clientType: "Individual",
        eventName: "Night",
        eventType: "Other",
        eventTypeOther: " Awards night ",
        eventDate: "2026-08-01",
        source: "Other",
        sourceOther: " Instagram ",
        privacyConsentAccepted: true,
      }),
    );
    expect(payload.eventType).toBe("Awards night");
    expect(payload.source).toBe("Other");
    expect(payload.referralDetails).toBe("Instagram");
  });

  it.each([
    ["09171234567", "0917 123 4567"],
    ["0917-abc-123", "0917 123"],
    ["091712345678999", "0917 123 4567"],
    ["+639171234567", "+63 917 123 4567"],
    ["+1 (415) 555", "+1415555"],
  ])("keeps only digits in the mobile number: %s", (typed, shown) => {
    expect(formatInquiryPhone(typed)).toBe(shown);
  });

  it("maps errors and picks the earliest date in Manila", () => {
    expect(mapInquirySubmitError(new Error("boom"))).toBe("boom");
    expect(mapInquirySubmitError({})).toBe("Unable to submit inquiry");
    expect(inquiryMinDate(new Date("2026-05-10T12:00:00.000Z"))).toBe("2026-05-10");
    expect(inquiryMinDate(new Date("2026-05-10T22:00:00.000Z"))).toBe("2026-05-11");
  });

  it("prefills source and channel from a public inquiry link", () => {
    const next = applyInquiryPrefill(form(), new URLSearchParams("source=Colleague+or+Friend&channel=pmcm-inquiry-link"));
    expect(next.source).toBe("Colleague or Friend");
    expect(next.channel).toBe("pmcm-inquiry-link");
  });
});
