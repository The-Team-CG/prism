"use client";

import {
  CoordinatorPreview, EventsPreview, InboxPreview, LandingBento, LandingClose, LandingFooter, LandingHero, LandingNav, LandingPage,
  LandingPhotoTile, LandingShowcase, LandingStatement, LandingTile, LiveBoardPreview,
} from "@prism/ui/landing";

const SECTIONS = [
  { label: "Inbox", href: "#inbox" },
  { label: "Event day", href: "#event-day" },
];
const SIGN_IN = { label: "Sign in", href: "/sign-in" };

/** Event Command's public page: a short front door for PMCM staff and coordinators, who only need to sign in. */
export function EventCommandLanding() {
  return (
    <LandingPage portal="event">
      <LandingNav links={SECTIONS} primary={SIGN_IN} />
      <main>
        <LandingHero
          title={["PMCM", "Event Command."]}
          sub="Inquiries, planning, suppliers, floorplans and the event day, for PMCM staff and coordinators."
          primary={SIGN_IN}
          photos={["awardsStage", "stageCrew", "ballroomGroup"]}
          device={<EventsPreview />}
          deviceKind="window"
          phoneDevice={<LiveBoardPreview />}
        />
        <LandingStatement
          text="Every inquiry, supplier and guest, | across every event, | in one | command."
          photos={["awardsStage", "stageCrew", "ballroomGroup"]}
        />
        <LandingShowcase
          id="inbox"
          title="Every event, every handoff."
          body="The inbox shows what needs PMCM next across all events: inquiries, conformes, quotes and payments."
          points={["One inbox for every event", "Clients, suppliers, finance", "Floorplans and the run sheet"]}
          photos={["awardsStage", "conferenceHall"]}
          wide
        >
          <InboxPreview />
        </LandingShowcase>
        <LandingBento title="And on the day itself." body="The run sheet, the floor and the suppliers, live.">
          <LandingTile id="event-day" variant="dark" photo="partyCrew" title="Coordinators run the day from their phone." body="Tasks, issues and the run sheet, with suppliers checking in as they arrive.">
            <CoordinatorPreview />
          </LandingTile>
          <LandingPhotoTile photo="stageCrew" />
        </LandingBento>
        <LandingClose title="Sign in to Event Command." body="For PMCM staff and coordinators." action={SIGN_IN} />
      </main>
      <LandingFooter label="Event Command" links={[...SECTIONS, SIGN_IN]} />
    </LandingPage>
  );
}
