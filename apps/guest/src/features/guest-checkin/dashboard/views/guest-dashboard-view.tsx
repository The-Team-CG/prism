"use client";

import { LogOut } from "lucide-react";
import { formatPortalDate } from "@prism/ui/format-date";
import { PrismGuestShell, PrismNoticeBanner, type PrismGuestArt } from "@prism/ui";
import { LoadingState } from "@prism/ui/components/loading-state";
import type { PrismGuestSession } from "@prism/types";
import { guestTabs } from "@/features/guest-shared/guest-tabs";
import { useGuestDashboardViewModel } from "../view-models/use-guest-dashboard-view-model";
import { formatArrivalTime, guestPassMoment } from "../model/guest-dashboard-rules";
import {
  GuestCheckInForm,
  GuestEventEnded,
  GuestFeedbackForm,
  GuestFeedbackThanks,
  GuestInvitation,
  GuestPassGames,
  GuestWhatsOn,
  GuestYoureIn,
} from "./sections/guest-dashboard-panels";

function GuestDashboardLoading() {
  return (
    <main className="grid min-h-screen place-items-center bg-background">
      <LoadingState label="Loading your pass…" />
    </main>
  );
}

type GuestDashboardVm = ReturnType<typeof useGuestDashboardViewModel>;

function GuestDashboardNotices({ vm }: { vm: GuestDashboardVm }) {
  return (
    <>
      {vm.error ? <PrismNoticeBanner role="alert" tone="danger">{vm.error}</PrismNoticeBanner> : null}
      {vm.notice ? <PrismNoticeBanner role="status" tone="success">{vm.notice}</PrismNoticeBanner> : null}
      {vm.refreshFailed ? <PrismNoticeBanner role="status" tone="warning">We could not refresh the event details. Your last loaded pass is shown. Check with registration for current instructions.</PrismNoticeBanner> : null}
    </>
  );
}

function LeaveButton({ onLeave }: { onLeave: () => void }) {
  // On a phone it is an icon where the other portals keep the account menu; wider screens spell it out.
  return (
    <button
      type="button"
      onClick={onLeave}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:rounded-md md:px-2"
    >
      <LogOut aria-hidden="true" className="size-5 md:size-4" />
      <span className="max-md:sr-only">Leave</span>
    </button>
  );
}

function arrivalLine(session: PrismGuestSession): string {
  const start = formatArrivalTime(session.startTime);
  return [start ? `Doors ${start}` : null, session.venue].filter(Boolean).join(" · ");
}

function firstName(name?: string): string | undefined {
  return name?.trim().split(/\s+/)[0] || undefined;
}

/** The headline over the art: the welcome on the day, thanks afterwards. */
function passArt(session: PrismGuestSession, moment: "today" | "after"): PrismGuestArt {
  if (moment === "today") return { marker: "Happening today", title: `Welcome to the ${session.eventName}`, detail: arrivalLine(session) || undefined };
  const name = firstName(session.checkInName);
  return {
    marker: [formatPortalDate(session.eventDate), session.venue].filter(Boolean).join(" · "),
    title: name ? `Thanks for coming, ${name}.` : "Thanks for coming.",
    detail: session.feedbackAvailability === "open" ? "Tell PMCM how it went. It takes 20 seconds." : session.eventName,
  };
}

/** After the event: feedback while it is open, thanks once sent, and a closing line once it has closed. */
function AfterTheEvent({ vm, session }: { vm: GuestDashboardVm; session: PrismGuestSession }) {
  if (session.feedbackReceiptId) return <GuestFeedbackThanks vm={vm} />;
  if (session.feedbackAvailability === "open") return <GuestFeedbackForm vm={vm} />;
  return <GuestEventEnded />;
}

/**
 * The guest's pass, shaped by where they are in the event. Before the day it is the invitation with the games beside
 * it; on the day, check-in in the arrival art, then "You're in" with what is on now; after the event, feedback in the
 * same art. Arrival and goodbye use the dithered art from the sign-in pages; the rest sits on the portals' light pages.
 */
export function GuestDashboardView() {
  const vm = useGuestDashboardViewModel();
  const session = vm.session;

  if (!session) return <GuestDashboardLoading />;
  const moment = guestPassMoment(session);
  const tabs = guestTabs(session, "pass");
  const actions = <LeaveButton onLeave={vm.leave} />;

  if (moment === "after" || (moment === "today" && !vm.checkedIn)) {
    return (
      <PrismGuestShell eventName={session.eventName} tabs={tabs} layout="art" art={passArt(session, moment)} actions={actions}>
        <div className="grid gap-4">
          <GuestDashboardNotices vm={vm} />
          {moment === "today" ? <GuestCheckInForm vm={vm} /> : <AfterTheEvent vm={vm} session={session} />}
        </div>
      </PrismGuestShell>
    );
  }

  if (moment === "today") {
    return (
      <PrismGuestShell eventName={session.eventName} tabs={tabs} layout="wide" actions={actions} lead={<GuestYoureIn session={session} />}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <GuestDashboardNotices vm={vm} />
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <GuestWhatsOn programme={vm.programme} />
            <GuestPassGames session={session} title="Play now" row />
          </div>
        </div>
      </PrismGuestShell>
    );
  }

  return (
    <PrismGuestShell eventName={session.eventName} tabs={tabs} layout="split" actions={actions} lead={<GuestInvitation session={session} />}>
      <div className="grid gap-4 lg:pt-12">
        <GuestDashboardNotices vm={vm} />
        <GuestPassGames session={session} />
      </div>
    </PrismGuestShell>
  );
}
