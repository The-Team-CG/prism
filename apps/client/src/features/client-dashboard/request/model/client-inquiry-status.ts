import type { PrismClientInquiry } from "@prism/types";
import { formatPortalDate } from "@prism/ui/format-date";

export type ClientInquiryStatus = {
  label: string;
  detail: string;
  tone: "waiting" | "accepted" | "closed";
  eventHref: string | null;
};

export function clientInquiryStatus(inquiry: PrismClientInquiry): ClientInquiryStatus {
  const decided = formatPortalDate(inquiry.decidedAt, "");
  switch (inquiry.state) {
    case "waiting":
      return { label: "Waiting for PMCM", detail: "PMCM will review it and reply by email.", tone: "waiting", eventHref: null };
    case "accepted":
      return {
        label: "Accepted",
        detail: inquiry.eventId ? "Open the event to see what's next." : "PMCM is setting up your event.",
        tone: "accepted",
        eventHref: inquiry.eventId ? `/dashboard/events/${encodeURIComponent(inquiry.eventId)}` : null,
      };
    case "not_accepted":
      return {
        label: decided ? `Not accepted · ${decided}` : "Not accepted",
        detail: inquiry.declineNote ?? "PMCM can't take on this event.",
        tone: "closed",
        eventHref: null,
      };
  }
}
