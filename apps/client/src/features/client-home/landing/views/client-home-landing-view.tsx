"use client";

import {
  BillingPreview, ClientEventPreview, ClientPortalPreview, FloorplanPreview, GuestPassPreview, LandingBento, LandingClose,
  LandingFooter, LandingHero, LandingNav, LandingPage, LandingPill, LandingShowcase, LandingStatement, LandingTile, LandingTrack,
  LandingPhotoTile,
} from "@prism/ui/landing";

const SECTIONS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Floorplans", href: "#floorplans" },
  { label: "Payments", href: "#payments" },
  { label: "Guest pass", href: "#guest-pass" },
];
const START = { label: "Start an inquiry", href: "/inquiry" };
const SIGN_IN = { label: "Sign in", href: "/sign-in" };

/** The client portal's public page: what planning with PMCM looks like, and the inquiry that starts it. */
export function ClientHomeLandingView() {
  return (
    <LandingPage portal="client">
      <LandingNav links={SECTIONS} signIn={SIGN_IN} primary={START} />
      <main>
        <LandingHero
          title={["Plan your event", "with PMCM,", "start to finish."]}
          sub="Send an inquiry in four short steps. Once PMCM takes your event on, the proposal, conforme, floorplan and payments live in one portal."
          primary={START}
          secondary={SIGN_IN}
          photos={["launchCrowd", "galaGroup", "ballroomGroup"]}
          device={<ClientPortalPreview />}
          deviceKind="window"
          phoneDevice={<ClientEventPreview />}
        />
        <LandingStatement
          text="From the first inquiry | to the final invoice, your event lives in one place, | with PMCM | beside you at every step."
          photos={["launchCrowd", "galaGroup", "ballroomGroup"]}
        />
        <LandingTrack
          id="how-it-works"
          title="Six stages, always in view."
          body="Your portal shows where the event stands and what PMCM needs from you next."
          steps={[
            ["Inquiry", "Date, guests and budget."],
            ["Proposal", "Review it and approve."],
            ["Conforme", "Sign online to open planning."],
            ["Planning", "Suppliers, layout, run sheet."],
            ["Event day", "Coordinators on site."],
            ["After", "Final billing and files."],
          ]}
        />
        <LandingShowcase
          id="floorplans"
          title="Your layout, drawn by PMCM."
          body="Send your seating and stage preferences. PMCM draws the official floorplan, and you see every approved version."
          points={["Preferences you can change", "Approved plans, read-only", "Every version kept"]}
          photos={["ballroomGroup", "awardsStage"]}
        >
          <FloorplanPreview />
        </LandingShowcase>
        <LandingBento title="Payments and guests, in the same place." body="Every milestone and every guest pass sits beside your plan.">
          <LandingTile
            id="guest-pass"
            variant="tall"
            photo="conferenceHall"
            title="Your guests get a pass."
            body="No app and no account. Guests open it with the event code, check in at the door and leave feedback after."
            footer={<LandingPill quiet href="/guest-pass-sample">Try the guest pass</LandingPill>}
          >
            <GuestPassPreview />
          </LandingTile>
          <LandingTile id="payments" title="Payments by milestone." body="Each milestone shows its amount and due date. Upload proof of payment and keep every receipt.">
            <BillingPreview />
          </LandingTile>
          <LandingPhotoTile photo="galaGroup" />
        </LandingBento>
        <LandingClose title="Tell PMCM about your event." body="Four short steps. PMCM reviews every inquiry and replies by email." action={START} />
      </main>
      <LandingFooter label="Client portal" links={[...SECTIONS, START, SIGN_IN]} />
    </LandingPage>
  );
}
