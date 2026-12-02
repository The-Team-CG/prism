"use client";

import { Briefcase, CalendarDays, FileText, Folder, Home, LayoutGrid, Radio, User, Wallet } from "lucide-react";
import { cn } from "../utils";
import {
  PreviewAction, PreviewCard, PreviewDone, PreviewDot, PreviewHead, PreviewMuted, PreviewPending, PreviewPhone, PreviewRow,
  PreviewTag, PreviewTitle, PreviewWindow, PreviewBar, usePreviewTick,
} from "./preview-parts";

/* Pictures of the client and supplier portals for their landing pages. The event, names and amounts are samples. */

const STAGES = ["Inquiry", "Proposal", "Conforme", "Planning", "Event day", "After"];

export function ClientEventPreview() {
  return (
    <PreviewCard>
      <PreviewHead month="MAR" day={14} label="Annual Sales Kickoff · 300 guests" title="Sign the conforme" />
      <ol className="mb-3 grid grid-cols-6 gap-1">
        {STAGES.map((stage, index) => (
          <li key={stage} className={cn("relative truncate pt-2 text-3xs text-muted-foreground", index === 2 && "font-bold text-ink")}>
            <span className={cn("absolute inset-x-0 top-0 h-1 rounded-full", index < 2 ? "bg-[var(--landing-accent)]" : index === 2 ? "bg-[linear-gradient(90deg,var(--landing-accent)_50%,var(--border)_50%)]" : "bg-border")} />
            {stage}
          </li>
        ))}
      </ol>
      <PreviewRow><span><PreviewDot tone="ok" />Proposal approved</span><PreviewTag>Feb 2</PreviewTag></PreviewRow>
      <PreviewRow><span><PreviewDot tone="accent" />Conforme ready to sign</span><PreviewTag>Today</PreviewTag></PreviewRow>
      <PreviewAction>Review and sign</PreviewAction>
    </PreviewCard>
  );
}

export function ClientPortalPreview() {
  return (
    <PreviewWindow address="client portal / home" active="Home" nav={[[Home, "Home"], [CalendarDays, "Events"], [LayoutGrid, "Floorplans"], [Wallet, "Billing"], [Folder, "Files"]]}>
      <ClientEventPreview />
    </PreviewWindow>
  );
}

function FloorplanTables() {
  const tables: { x: number; y: number }[] = [];
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 5; column += 1) {
      if (row === 0 && (column === 1 || column === 3)) continue;
      tables.push({ x: 62 + column * 62, y: 108 + row * 50 });
    }
  }
  return tables.map(({ x, y }) => (
    <g key={`${x}-${y}`}>
      {Array.from({ length: 8 }, (_, seat) => {
        const angle = (seat / 8) * Math.PI * 2;
        return <circle key={seat} cx={x + Math.cos(angle) * 19} cy={y + Math.sin(angle) * 19} r="3.2" fill="#d6d1ca" />;
      })}
      <circle cx={x} cy={y} r="13" fill="#fff" stroke="#c9c3bb" />
    </g>
  ));
}

export function FloorplanPreview() {
  return (
    <PreviewCard>
      <PreviewHead label="Grand Ballroom · version 3" title="Approved by PMCM" aside={<PreviewTag><PreviewDot tone="ok" />Read-only</PreviewTag>} />
      <svg viewBox="0 0 372 270" className="block w-full rounded-[14px] bg-background">
        <rect x="12" y="12" width="348" height="246" rx="10" fill="none" stroke="#d0ccc6" strokeWidth="1.5" />
        <rect x="116" y="24" width="140" height="40" rx="6" fill="var(--landing-accent)" />
        <text x="186" y="49" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--landing-accent-on)">Stage</text>
        <FloorplanTables />
        <rect x="138" y="88" width="96" height="36" rx="6" fill="none" stroke="var(--landing-accent)" strokeDasharray="4 4" opacity=".6" />
        <text x="186" y="110" textAnchor="middle" fontSize="10" fill="#8b847d">Dance floor</text>
        <text x="186" y="248" textAnchor="middle" fontSize="10" fill="#8b847d">Entrance</text>
      </svg>
    </PreviewCard>
  );
}

export function BillingPreview() {
  return (
    <PreviewCard>
      <PreviewMuted>Annual Sales Kickoff</PreviewMuted>
      <PreviewTitle className="mb-2">Payments</PreviewTitle>
      <PreviewRow><PreviewDone /><span className="flex-1"><b>Deposit · 50%</b><PreviewMuted>Paid Feb 2 · receipt on file</PreviewMuted></span><b>₱425,000</b></PreviewRow>
      <PreviewRow><PreviewPending /><span className="flex-1"><b>Second payment · 30%</b><span className="block text-xs font-semibold text-attention">Due Mar 1</span></span><b>₱255,000</b></PreviewRow>
      <PreviewRow><PreviewPending /><span className="flex-1"><b>Balance · 20%</b><PreviewMuted>After the event</PreviewMuted></span><b>₱170,000</b></PreviewRow>
      <PreviewAction>Upload proof of payment</PreviewAction>
    </PreviewCard>
  );
}

export function QuotePreview() {
  return (
    <PreviewCard>
      <PreviewHead month="MAR" day={14} label="Annual Sales Kickoff · 300 guests" title="Lights and sound" />
      <div className="flex justify-between text-xs"><span className="font-semibold text-attention">Quote due Feb 10</span><span className="text-muted-foreground">3 days left</span></div>
      <PreviewBar value={70} />
      <p className="mt-2.5 text-2xs font-semibold text-muted-foreground">What PMCM needs</p>
      <ul className="mt-1.5 grid gap-1.5">
        {["Stage wash and 8 moving heads", "Two wireless mics and a lectern mic", "Operator from 4:00 PM to midnight"].map((item) => (
          <li key={item} className="flex items-baseline gap-2"><span className="size-[5px] shrink-0 -translate-y-0.5 rounded-full bg-[var(--landing-accent)]" />{item}</li>
        ))}
      </ul>
      <p className="mt-2.5 text-2xs font-semibold text-muted-foreground">Your quote</p>
      <span className="mt-1.5 flex h-10 items-center rounded-xl border border-border px-3 text-sm font-semibold"><span className="mr-1.5 font-medium text-muted-foreground">₱</span>186,000</span>
      <PreviewAction>Submit quote</PreviewAction>
    </PreviewCard>
  );
}

export function SupplierWorkPreview() {
  return (
    <PreviewCard>
      <PreviewMuted>Good morning, Lumen Lights</PreviewMuted>
      <PreviewTitle className="mb-1.5">Your work with PMCM</PreviewTitle>
      <PreviewRow><span><PreviewDot tone="warn" /><b>Quote due Feb 10</b><PreviewMuted>Lights and sound · Annual Sales Kickoff</PreviewMuted></span><PreviewTag>3 days</PreviewTag></PreviewRow>
      <PreviewRow><span><PreviewDot tone="accent" /><b>Revision open</b><PreviewMuted>Stage lighting · Year-end party</PreviewMuted></span><PreviewTag>Until Feb 14</PreviewTag></PreviewRow>
      <PreviewRow><span><PreviewDot tone="ok" /><b>Booked · load-in Mar 14</b><PreviewMuted>Product launch · PO 2027-0143</PreviewMuted></span><PreviewTag>1:00 PM</PreviewTag></PreviewRow>
      <PreviewAction>Open quote request</PreviewAction>
    </PreviewCard>
  );
}

export function SupplierPortalPreview() {
  return (
    <PreviewWindow address="supplier portal / home" active="Home" nav={[[Home, "Home"], [FileText, "Quotes"], [Briefcase, "Bookings"], [Radio, "Event day"], [User, "Account"]]}>
      <SupplierWorkPreview />
    </PreviewWindow>
  );
}

export function BookingPreview() {
  return (
    <PreviewCard>
      <PreviewMuted>Booking · PO 2027-0143</PreviewMuted>
      <PreviewTitle className="mb-2">You&apos;re booked for Mar 14</PreviewTitle>
      <PreviewRow><span>Contract details</span><span className="text-xs font-semibold text-success">Signed</span></PreviewRow>
      <PreviewRow><span>Load-in</span><b>Mar 14 · 1:00 PM</b></PreviewRow>
      <p className="mb-1 mt-2.5 text-2xs font-semibold text-muted-foreground">Before load-in</p>
      <PreviewRow><PreviewDone /><span className="flex-1">Power needs sent</span></PreviewRow>
      <PreviewRow><PreviewDone /><span className="flex-1">Load-in route confirmed</span></PreviewRow>
      <PreviewRow><PreviewPending /><span className="flex-1">Crew list</span><span className="text-xs font-semibold text-attention">Due Mar 10</span></PreviewRow>
      <PreviewAction>Send crew list</PreviewAction>
    </PreviewCard>
  );
}

const DAY_STATES = [["Arrived", "1:04 PM"], ["Setting up", "Now"], ["Done", "Ready"]] as const;

/** The supplier's event-day status walks arrived, setting up, done. */
export function DayStatusPreview() {
  const current = (usePreviewTick(3000) + 1) % 3;
  return (
    <PreviewPhone>
      <PreviewCard>
        <PreviewMuted>Today · Grand Ballroom</PreviewMuted>
        <PreviewTitle>Lights and sound</PreviewTitle>
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {DAY_STATES.map(([label, detail], index) => (
            <span key={label} className={cn("min-h-16 rounded-[14px] p-2.5 transition-colors duration-500", index < current && "bg-success-soft", index === current && "bg-[var(--landing-accent)] text-[var(--landing-accent-on)]", index > current && "bg-background")}>
              <b className="block">{label}</b><small className={cn("text-2xs", index === current ? "opacity-80" : "text-muted-foreground")}>{detail}</small>
            </span>
          ))}
        </div>
        <PreviewAction>Mark set up done</PreviewAction>
      </PreviewCard>
      <PreviewCard><PreviewMuted>From your coordinator</PreviewMuted><b>Load in through service lift B. Sound check at 4:30 PM.</b></PreviewCard>
      <PreviewCard>
        <PreviewMuted>Crew on site</PreviewMuted>
        <PreviewRow><PreviewDone /><span className="flex-1">Mark Reyes · lead</span></PreviewRow>
        <PreviewRow><PreviewDone /><span className="flex-1">Two riggers</span></PreviewRow>
        <PreviewRow><PreviewPending /><span className="flex-1">Operator</span><PreviewTag>4:00 PM</PreviewTag></PreviewRow>
      </PreviewCard>
    </PreviewPhone>
  );
}
