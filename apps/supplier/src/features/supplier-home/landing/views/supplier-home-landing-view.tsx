"use client";

import {
  BookingPreview, DayStatusPreview, LandingBento, LandingClose, LandingFooter, LandingHero, LandingNav, LandingPage, LandingPill,
  LandingShowcase, LandingStatement, LandingTile, QuotePreview, SupplierPortalPreview, SupplierWorkPreview,
} from "@prism/ui/landing";

const SECTIONS = [
  { label: "Quotes", href: "#quotes" },
  { label: "Bookings", href: "#bookings" },
  { label: "Event day", href: "#event-day" },
  { label: "Apply", href: "#apply" },
];
const SIGN_IN = { label: "Sign in", href: "/sign-in" };
const APPLY = { label: "Apply to supply", href: "/apply" };

/** The supplier portal's public page: what working with PMCM looks like, sign-in, and the application for new suppliers. */
export function SupplierHomeLandingView() {
  return (
    <LandingPage portal="supplier">
      <LandingNav links={SECTIONS} primary={SIGN_IN} />
      <main>
        <LandingHero
          title={["Quotes, bookings", "and event day", "for PMCM suppliers."]}
          sub="PMCM sends each request as a link. Quote it, follow the booking, and update PMCM from the venue."
          primary={SIGN_IN}
          secondary={APPLY}
          photos={["stageCrew", "partyCrew", "awardsStage"]}
          device={<SupplierPortalPreview />}
          deviceKind="window"
          phoneDevice={<SupplierWorkPreview />}
        />
        <LandingStatement
          text="Every request | arrives with the scope written down, | and every booking | says when to load in."
          photos={["stageCrew", "partyCrew", "awardsStage"]}
        />
        <LandingShowcase
          id="quotes"
          title="Every request, with the scope written down."
          body="Each request names the event, the date, what PMCM needs and when your quote is due."
          points={["Scope and guest count", "Due date and revision window", "One link, no back-and-forth"]}
          photos={["awardsStage", "conferenceHall"]}
        >
          <QuotePreview />
        </LandingShowcase>
        <LandingBento title="From booking to load-out." body="What's confirmed, what's due, and where your crew stands.">
          <LandingTile id="event-day" variant="tall" photo="stageCrew" title="Event day, from your phone." body="Mark your crew arrived, setting up and done. Your coordinator sees it as it happens.">
            <DayStatusPreview />
          </LandingTile>
          <LandingTile id="bookings" title="Bookings you can act on." body="Once PMCM selects you, the booking holds the PO, the contract details and what to confirm before load-in.">
            <BookingPreview />
          </LandingTile>
          <LandingTile
            id="apply"
            variant="dark"
            photo="partyCrew"
            title="New to PMCM? Apply to supply."
            body="Catering, lights and sound, staging, florals and more. Send your details once and check your application status anytime."
            footer={<><LandingPill href={APPLY.href} arrow>{APPLY.label}</LandingPill><LandingPill quiet href="/status">Check application status</LandingPill></>}
          />
        </LandingBento>
        <LandingClose title="Your requests are in the portal." body="Sign in with the email PMCM has on file." action={SIGN_IN} />
      </main>
      <LandingFooter label="Supplier portal" links={[...SECTIONS, SIGN_IN, APPLY, { label: "Application status", href: "/status" }]} />
    </LandingPage>
  );
}
