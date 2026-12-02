"use client";

import {
  CheckInPreview, FeedbackPreview, GuestPassPreview, LandingBento, LandingClose, LandingFooter, LandingHero, LandingNav, LandingPage,
  LandingPhotoTile, LandingShowcase, LandingStatement, LandingTile, PinPreview, ProgrammePreview,
} from "@prism/ui/landing";

const SECTIONS = [
  { label: "Your pass", href: "#your-pass" },
  { label: "Check-in", href: "#check-in" },
  { label: "Games", href: "#games" },
  { label: "Feedback", href: "#feedback" },
];
const OPEN = { label: "Open my pass", href: "/open" };
const JOIN = { label: "Join a game", href: "/games/join" };

/** The guest portal's public page: what the pass does on the night, and the code that opens it. */
export function GuestHomeLandingView() {
  return (
    <LandingPage portal="guest">
      <LandingNav links={SECTIONS} primary={OPEN} />
      <main>
        <LandingHero
          title={["Your event pass.", "No app,", "no account."]}
          sub="Type the code from your invitation to open your pass. Check in at the door, play the host's games, and say how it went."
          primary={OPEN}
          secondary={JOIN}
          photos={["conferenceHall", "hostMic", "galaGroup"]}
          device={<GuestPassPreview />}
          deviceKind="phone"
          phoneDevice={<GuestPassPreview />}
          phoneCrop="-mb-[300px]"
        />
        <LandingStatement
          text="One code opens your night: | the door, the programme, | the games | and the goodbye."
          photos={["conferenceHall", "hostMic", "galaGroup"]}
        />
        <LandingShowcase
          id="your-pass"
          title="The whole event on one pass."
          body="Date, venue and the programme, from the moment you type your code."
          points={["Date and venue", "What's on now and next", "Works on any phone"]}
          photos={["galaGroup", "launchCrowd"]}
        >
          <ProgrammePreview />
        </LandingShowcase>
        <LandingBento title="At the door, on the night, and after." body="Your pass keeps up with the event, so you don't have to.">
          <LandingTile id="check-in" title="Check in at the door." body="Check yourself in on your phone, or let the registration desk find your name.">
            <CheckInPreview />
          </LandingTile>
          <LandingTile id="games" title="Play along with the big screen." body="Join the host's game with the PIN on screen, or play the event's games on your own.">
            <PinPreview />
          </LandingTile>
          <LandingTile id="feedback" title="Say how it went." body="One short form after the event. Your answers go to the people who ran it.">
            <FeedbackPreview />
          </LandingTile>
          <LandingPhotoTile photo="hostMic" />
        </LandingBento>
        <LandingClose title="Got your code?" body="It's on your invitation. Type it in and your pass opens." action={OPEN} />
      </main>
      <LandingFooter label="Guest pass" links={[...SECTIONS, OPEN, JOIN]} />
    </LandingPage>
  );
}
