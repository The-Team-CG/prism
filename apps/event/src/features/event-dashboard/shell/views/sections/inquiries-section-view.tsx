"use client";

import { InquiryViews } from "./inquiry-views";
import { ClientOnboardingTracker } from "@/features/clients/onboarding";
import { InquiryIntakeLog } from "@/features/inquiries/intake";
import { inquiryFunnel } from "@/features/inquiries/intake/model/inquiry-intake-rules";
import { ConformeDraftReviewView } from "@/features/inquiries/conforme-drafts";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";
import { eventWorkspaceHref } from "../../model/event-dashboard-routing";

export function EventDashboardInquiriesSectionView() {
  const {
    reference,
    acceptInquiry,
    pendInquiry,
    declineInquiry,
    mergeInquiry,
    logInquiryOnBehalf,
    busy,
    openConformeUpload,
    sendConformeReminder,
  } = useEventDashboardLoadedRouteViewModel();
  return (
    <InquiryViews
      funnel={inquiryFunnel(reference.inquiries)}
      intake={
        <InquiryIntakeLog
          inquiries={reference.inquiries}
          onAccept={acceptInquiry}
          onPend={pendInquiry}
          onDecline={declineInquiry}
          onMerge={mergeInquiry}
          onLogOnBehalf={logInquiryOnBehalf}
          reviewMeetingHref={(inquiryId) => {
            const original = reference.events.find((event) => event.inquiryId === inquiryId);
            // Presentation and review meetings are scheduled from Planning › Proposal.
            return original ? `${eventWorkspaceHref(original.id, "briefing")}?part=proposal` : null;
          }}
          busy={Boolean(busy)}
        />
      }
      onboarding={
        <ClientOnboardingTracker
          inquiries={reference.inquiries}
          onUploadConforme={openConformeUpload}
          onSendReminder={sendConformeReminder}
          busy={Boolean(busy)}
        />
      }
      followUp={<ConformeDraftReviewView inquiries={reference.inquiries} />}
    />
  );
}
