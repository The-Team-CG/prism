import { describe, expect, it } from "vitest";
import { PRISM_PRIVACY_NOTICE_VERSION } from "../index.js";
import { answerInquiryQuestionsSchema, askInquiryClientSchema, correctInquiryDetailSchema, createPrismInquirySchema, inquiryAskLines } from "./index.js";

describe("inquiry details", () => {
  it.each([
    { input: { field: "expectedGuests", value: "250", reason: "Client added a team" }, valid: true },
    { input: { field: "expectedGuests", value: "two hundred", reason: "Typo" }, valid: false },
    { input: { field: "eventDate", value: "", reason: "Unknown" }, valid: false },
    { input: { field: "budgetRange", value: "", reason: "Client is checking with finance" }, valid: true },
    { input: { field: "budgetRange", value: "About a million", reason: "Phone call" }, valid: false },
    { input: { field: "phone", value: "0917 123 4567", reason: " " }, valid: false },
    { input: { field: "clientName", value: "Someone else", reason: "Not correctable" }, valid: false },
  ])("accepts a correction only with a valid value and a reason: $input.field=$input.value", ({ input, valid }) => {
    expect(correctInquiryDetailSchema.safeParse(input).success).toBe(valid);
  });

  it("takes the form's answers as their own fields and no longer needs a message", () => {
    const parsed = createPrismInquirySchema.parse({
      clientName: "Ana", email: "ana@example.test", eventName: "Summit", eventDate: "2027-03-14", clientType: "Corporate", source: "Other",
      privacyConsentAccepted: true, privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION, expectedGuests: 200, budgetRange: "PHP 500k-1M", replyPriority: "Urgent",
    });
    expect(parsed).toMatchObject({ message: "", expectedGuests: 200, budgetRange: "PHP 500k-1M", replyPriority: "Urgent" });
    expect(createPrismInquirySchema.safeParse({ ...parsed, budgetRange: "Lots" }).success).toBe(false);
  });

  it("describes the ask in PMCM's words, leaving out what the client did not give", () => {
    expect(inquiryAskLines({ expectedGuests: 200, venueCity: "Makati", venueArea: "Metro Manila", venueStatus: "Shortlisted", budgetRange: null, replyPriority: "Urgent" })).toEqual([
      { label: "Guests", value: "200" },
      { label: "Venue", value: "Makati, Metro Manila · shortlisted" },
      { label: "Reply", value: "Urgent" },
    ]);
  });

  it.each([
    { schema: askInquiryClientSchema, input: { fields: ["phone"] }, valid: true },
    { schema: askInquiryClientSchema, input: { note: "Which hall?" }, valid: true },
    { schema: askInquiryClientSchema, input: { fields: [], note: " " }, valid: false },
    { schema: askInquiryClientSchema, input: { fields: ["eventName"] }, valid: false },
    { schema: answerInquiryQuestionsSchema, input: { answers: { expectedGuests: "250" } }, valid: true },
    { schema: answerInquiryQuestionsSchema, input: { answers: { budgetRange: "" }, message: "Still checking" }, valid: true },
    { schema: answerInquiryQuestionsSchema, input: { answers: { budgetRange: "" } }, valid: false },
    { schema: answerInquiryQuestionsSchema, input: { answers: { expectedGuests: "lots" } }, valid: false },
    { schema: answerInquiryQuestionsSchema, input: { answers: { clientName: "Someone" } }, valid: false },
  ])("asks and answers only about what the client can fill in: %#", ({ schema, input, valid }) => {
    expect(schema.safeParse(input).success).toBe(valid);
  });
});
