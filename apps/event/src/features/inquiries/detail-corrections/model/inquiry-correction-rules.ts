import {
  INQUIRY_BUDGET_RANGES,
  INQUIRY_DATE_FLEXIBILITY_OPTIONS,
  INQUIRY_VENUE_AREA_OPTIONS,
  INQUIRY_VENUE_STATUSES,
  type InquiryCorrectableField,
  type PrismInquiry,
} from "@prism/types";

export const INQUIRY_FIELD_CHOICES: Partial<Record<InquiryCorrectableField, readonly string[]>> = {
  venueArea: INQUIRY_VENUE_AREA_OPTIONS,
  venueStatus: INQUIRY_VENUE_STATUSES,
  dateFlexibility: INQUIRY_DATE_FLEXIBILITY_OPTIONS,
  budgetRange: INQUIRY_BUDGET_RANGES,
};

export function inquiryFieldValue(inquiry: PrismInquiry, field: InquiryCorrectableField): string {
  const value = inquiry[field];
  if (field === "eventDate") return String(value ?? "").slice(0, 10);
  return value == null ? "" : String(value);
}

export function canCorrectInquiry(inquiry: Pick<PrismInquiry, "status">): boolean {
  return inquiry.status === "new" || inquiry.status === "pending";
}
