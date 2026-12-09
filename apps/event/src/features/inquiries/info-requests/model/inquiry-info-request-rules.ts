import type { InquiryAskableField, PrismInquiry, PrismInquiryInfoRequest } from "@prism/types";
import { inquiryDateLooksWrong } from "@/features/inquiries/intake/model/inquiry-review-rules";

type SuggestionSource = Pick<PrismInquiry, "eventDate" | "phone" | "expectedGuests" | "budgetRange" | "venueCity" | "venueStatus" | "dateFlexibility">;

export function suggestedInquiryQuestions(inquiry: SuggestionSource, now = new Date()): InquiryAskableField[] {
  const gaps: Array<[InquiryAskableField, boolean]> = [
    ["eventDate", inquiryDateLooksWrong(inquiry.eventDate, now)],
    ["expectedGuests", !inquiry.expectedGuests],
    ["phone", !inquiry.phone],
    ["venueCity", !inquiry.venueCity && inquiry.venueStatus !== "Not applicable yet"],
    ["budgetRange", !inquiry.budgetRange || inquiry.budgetRange === "TBD / Flexible"],
  ];
  return gaps.flatMap(([field, missing]) => (missing ? [field] : []));
}

export function openInquiryRequest(requests: PrismInquiryInfoRequest[]): PrismInquiryInfoRequest | null {
  return requests.find((request) => request.status === "open") ?? null;
}

export function answeredInquiryRequests(requests: PrismInquiryInfoRequest[]): PrismInquiryInfoRequest[] {
  return requests.filter((request) => request.status === "answered");
}
