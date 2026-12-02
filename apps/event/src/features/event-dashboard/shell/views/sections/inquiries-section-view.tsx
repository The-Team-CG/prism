"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { InquiryIntakeLog } from "@/features/inquiries/intake";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";
import { eventWorkspaceHref } from "../../model/event-dashboard-routing";

/**
 * Inquiries hold only what PMCM has not decided yet. An accepted inquiry is already an event, so its briefing,
 * proposal and conforme are worked from that event (Events shows them by stage), not from a second list here.
 */
export function EventDashboardInquiriesSectionView() {
  const { reference, acceptInquiry, pendInquiry, declineInquiry, mergeInquiry, logInquiryOnBehalf, busy } = useEventDashboardLoadedRouteViewModel();
  return (
    <div className="grid gap-3">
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
      <Link href="/dashboard/events" className="inline-flex items-center gap-1.5 justify-self-start text-sm text-muted-foreground hover:text-foreground">
        Accepted inquiries are events now: their briefing, proposal and conforme are in Events
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}
