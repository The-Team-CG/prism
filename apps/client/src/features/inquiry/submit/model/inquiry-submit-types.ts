import { INQUIRY_CLIENT_CATEGORIES, PRISM_PRIVACY_NOTICE_VERSION } from "@prism/types";

export type InquiryForm = {
  clientName: string;
  companyName: string;
  email: string;
  phoneNumber: string;
  clientType: string;
  eventName: string;
  eventType: string;
  eventTypeOther: string;
  eventDate: string;
  dateFlexibility: string;
  expectedGuests: string;
  venueArea: string;
  venueCity: string;
  venueStatus: string;
  budgetRange: string;
  inquiryPriority: string;
  message: string;
  seatingArrangement: string;
  stagePosition: string;
  setupNotes: string;
  source: string;
  sourceOther: string;
  channel: string;
  privacyConsentAccepted: boolean;
  privacyNoticeVersion: string;
  marketingConsentAccepted: boolean;
};

export type InquirySubmitStatus = "idle" | "loading" | "submitted" | "error";

export const INQUIRY_WIZARD_STEPS = ["Your event", "Venue and budget", "Your details", "Review and send"] as const;

export const INQUIRY_CLIENT_TYPES = INQUIRY_CLIENT_CATEGORIES;
export const INQUIRY_OTHER_OPTION = "Other";
export const INQUIRY_REFERRAL_SOURCES = [
  "P.R.I.S.M Website",
  "PMCM Facebook",
  "BNI Referral",
  "Colleague or Friend",
  "Attended a PMCM Event",
  "Other",
] as const;

export const INITIAL_INQUIRY_FORM: InquiryForm = {
  clientName: "",
  companyName: "",
  email: "",
  phoneNumber: "",
  clientType: "",
  eventName: "",
  eventType: "",
  eventTypeOther: "",
  eventDate: "",
  dateFlexibility: "",
  expectedGuests: "",
  venueArea: "",
  venueCity: "",
  venueStatus: "",
  budgetRange: "",
  inquiryPriority: "",
  message: "",
  seatingArrangement: "",
  stagePosition: "",
  setupNotes: "",
  source: "",
  sourceOther: "",
  channel: "",
  privacyConsentAccepted: false,
  privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
  marketingConsentAccepted: false,
};
