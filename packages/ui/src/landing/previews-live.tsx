"use client";

import { CalendarDays, Inbox, Star, Truck, Users, Wallet } from "lucide-react";
import { cn } from "../utils";
import {
  PreviewAction, PreviewBar, PreviewCard, PreviewDate, PreviewDone, PreviewDot, PreviewHead, PreviewMuted, PreviewPending,
  PreviewPhone, PreviewRow, PreviewStats, PreviewTag, PreviewTitle, PreviewWindow, usePreviewTick,
} from "./preview-parts";

/* Pictures of the guest pass and of Event Command for their landing pages. The event, names and figures are samples. */

export function GuestPassPreview() {
  return (
    <PreviewPhone>
      <PreviewCard ink className="!border-0">
        <PreviewMuted ink>You&apos;re invited</PreviewMuted>
        <PreviewTitle className="mb-3 mt-1 text-xl">Annual Sales Kickoff</PreviewTitle>
        <div className="flex items-center gap-2.5"><PreviewDate month="MAR" day={14} /><span><b>Saturday, 6:00 PM</b><PreviewMuted ink>Grand Ballroom</PreviewMuted></span></div>
      </PreviewCard>
      <PreviewCard><div className="flex items-center gap-2.5"><PreviewDone /><span><b>You&apos;re in</b><PreviewMuted>Checked in at 6:12 PM · Table 12</PreviewMuted></span></div></PreviewCard>
      <PreviewCard>
        <PreviewMuted>Now</PreviewMuted><b>Welcome dinner</b><PreviewBar value={62} />
        <PreviewMuted className="mt-2.5">Next · 8:00 PM</PreviewMuted><b>Awards night</b>
      </PreviewCard>
      <PreviewCard ink className="!border-0 flex items-center gap-2.5">
        <b className="flex-1">The host&apos;s game is live</b>
        <PreviewAction className="m-0 h-[34px] w-auto px-3.5">Join</PreviewAction>
      </PreviewCard>
    </PreviewPhone>
  );
}

const PROGRAMME = [["Registration and cocktails", "6:00 PM"], ["Welcome dinner", "Now"], ["Awards night", "8:00 PM"], ["Live band", "9:30 PM"], ["Dress code", "Smart casual"]] as const;

export function ProgrammePreview() {
  return (
    <PreviewCard>
      <PreviewHead month="MAR" day={14} label="Grand Ballroom · 6:00 PM" title="What's on" />
      {PROGRAMME.map(([item, time], index) => (
        <PreviewRow key={item}>
          {index === 0 ? <PreviewDone /> : index === 1 ? <span className="ml-1.5"><PreviewDot tone="accent" /></span> : <PreviewPending />}
          <span className="flex-1">{index === 1 ? <><b>{item}</b><PreviewBar value={62} /></> : item}</span>
          <PreviewTag>{time}</PreviewTag>
        </PreviewRow>
      ))}
    </PreviewCard>
  );
}

export function CheckInPreview() {
  return (
    <PreviewCard className="px-[18px] py-[26px] text-center">
      <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-success text-2xl text-white">✓</span>
      <PreviewTitle className="text-2xl">You&apos;re in, Isabel</PreviewTitle>
      <PreviewMuted className="mt-1">Checked in at 6:12 PM</PreviewMuted>
      <PreviewStats items={[["Your table", "12"], ["Dinner starts", "6:30 PM"]]} />
    </PreviewCard>
  );
}

/** The last PIN digit is typed, then cleared, so the slots look live. */
export function PinPreview() {
  const typed = usePreviewTick(1600) % 2 === 1;
  const slots = ["4", "8", "2", "", "1", "9", typed ? "6" : ""];
  return (
    <PreviewCard ink className="px-[18px] py-6 text-center">
      <PreviewTitle className="text-xl">Join the host&apos;s game</PreviewTitle>
      <PreviewMuted ink className="mt-1">Type the PIN on the big screen</PreviewMuted>
      <div className="mb-1 mt-3.5 flex justify-center gap-1.5">
        {slots.map((digit, index) => index === 3
          ? <i key={index} className="w-2" />
          : <span key={index} className={cn("grid h-11 w-[34px] place-items-center rounded-[10px] bg-white font-heading text-xl font-bold text-ink shadow-[0_3px_0_rgba(0,0,0,.35)]", index === 6 && !typed && "ring-[3px] ring-[var(--landing-accent)]")}>{digit}</span>)}
      </div>
      <PreviewAction className="h-[46px] text-[15px]">Join</PreviewAction>
    </PreviewCard>
  );
}

export function FeedbackPreview() {
  return (
    <PreviewCard>
      <PreviewMuted>Annual Sales Kickoff</PreviewMuted>
      <PreviewTitle>How was the night?</PreviewTitle>
      <div className="my-2.5 flex gap-1.5">
        {[1, 2, 3, 4, 5].map((value) => <Star key={value} className={cn("size-[26px]", value < 5 ? "fill-[#f0a030] text-[#f0a030]" : "fill-[#ddd8d1] text-[#ddd8d1]")} />)}
      </div>
      <span className="block min-h-16 rounded-xl border border-border px-3 py-2.5">The awards ran a bit long, but dinner was lovely.</span>
      <PreviewAction>Send feedback</PreviewAction>
    </PreviewCard>
  );
}

const ARRIVALS = [
  ["accent", "New inquiry", "Product launch, 150 guests"], ["ok", "Supplier arrived", "Catering"], ["warn", "Quote received", "Florals"],
  ["ok", "Payment confirmed", "Second payment"], ["accent", "Layout preferences", "Year-end party"],
] as const;
const INBOX = [
  ["accent", "New inquiry", "Leadership offsite, 80 guests", "2h"], ["ok", "Conforme signed", "Annual Sales Kickoff", "4h"],
  ["warn", "Quote received", "Lights and sound", "Today"], ["warn", "Proof of payment", "Deposit", "Today"],
] as const;
const STAFF_NAV: Parameters<typeof PreviewWindow>[0]["nav"] = [[Inbox, "Inbox"], [CalendarDays, "Events"], [Users, "Clients"], [Truck, "Suppliers"], [Wallet, "Finance"]];

/** A new item lands at the top of the inbox every few seconds. */
export function InboxPreview() {
  const arrived = usePreviewTick(3500);
  const fresh = Array.from({ length: Math.min(arrived, 4) }, (_, index) => {
    const [tone, title, detail] = ARRIVALS[(arrived - 1 - index) % ARRIVALS.length];
    return [tone, title, detail, "now"] as const;
  });
  const rows = [...fresh, ...INBOX].slice(0, 4);
  return (
    <PreviewWindow address="event command / inbox" active="Inbox" nav={STAFF_NAV}>
      <PreviewCard>
        <PreviewHead label="Needs PMCM next" title="Inbox" aside={<PreviewTag>5 items</PreviewTag>} />
        {rows.map(([tone, title, detail, when], index) => (
          <PreviewRow key={`${arrived}-${index}`} className={index === 0 && arrived > 0 ? "animate-in fade-in slide-in-from-top-2 duration-500" : undefined}>
            <span><PreviewDot tone={tone} /><b>{title}</b> · {detail}</span><PreviewTag>{when}</PreviewTag>
          </PreviewRow>
        ))}
      </PreviewCard>
      <PreviewStats items={[["This week", <span key="w" className="font-heading text-3xl">4 events</span>], ["Quotes due", <span key="q" className="font-heading text-3xl">7</span>]]} />
    </PreviewWindow>
  );
}

const EVENTS = [
  ["Leadership offsite", "80 guests · Apr 22", "accent", "Inquiry"], ["Annual Sales Kickoff", "300 guests · Mar 14", "warn", "Conforme"],
  ["Year-end party", "450 guests · Mar 28", "none", "Planning"], ["Product launch", "300 guests · today", "ok", "Live now"],
] as const;

export function EventsPreview() {
  return (
    <PreviewWindow address="event command / events" active="Events" nav={STAFF_NAV}>
      <PreviewCard>
        <PreviewHead label="This quarter" title="Events" aside={<PreviewTag>4 active</PreviewTag>} />
        {EVENTS.map(([name, detail, tone, stage]) => (
          <PreviewRow key={name}><span className="flex-1"><b>{name}</b><PreviewMuted>{detail}</PreviewMuted></span><PreviewTag><PreviewDot tone={tone} />{stage}</PreviewTag></PreviewRow>
        ))}
      </PreviewCard>
      <PreviewStats items={[["Quotes due", <span key="q" className="font-heading text-3xl">7</span>], ["Payments to confirm", <span key="p" className="font-heading text-3xl">3</span>]]} />
    </PreviewWindow>
  );
}

export function LiveBoardPreview() {
  return (
    <PreviewCard>
      <PreviewHead label="Live now · Grand Ballroom" title="Product launch" aside={<PreviewTag><PreviewDot tone="ok" />On time</PreviewTag>} />
      <PreviewMuted>Guests checked in</PreviewMuted>
      <div className="flex items-baseline gap-1.5"><span className="font-heading text-3xl font-semibold">212</span><PreviewMuted>of 300</PreviewMuted></div>
      <PreviewBar value={71} />
      <PreviewStats items={[["Open issues", "1"], ["Suppliers on site", "5 of 6"]]} />
      <PreviewRow className="mt-2 border-t"><span><PreviewDot tone="danger" />Mic 2 cutting out</span><PreviewTag>Assigned · Ana</PreviewTag></PreviewRow>
    </PreviewCard>
  );
}

export function CoordinatorPreview() {
  return (
    <PreviewPhone>
      <PreviewCard ink className="!border-0">
        <PreviewMuted ink>Now · until 7:00 PM</PreviewMuted><PreviewTitle>Cocktails</PreviewTitle><PreviewBar ink value={45} />
      </PreviewCard>
      <PreviewCard>
        <PreviewMuted>Your next</PreviewMuted>
        <PreviewRow><span><PreviewDot tone="danger" /><b>Mic 2 cutting out</b></span><PreviewTag>Issue</PreviewTag></PreviewRow>
        <PreviewRow><span><PreviewDot tone="warn" />Seat the VIP table</span><span className="text-xs font-semibold text-attention">5 min late</span></PreviewRow>
        <PreviewRow><span><PreviewDot />Awards cue to AV</span><PreviewTag>7:50 PM</PreviewTag></PreviewRow>
      </PreviewCard>
      <PreviewCard>
        <PreviewMuted>Suppliers on site</PreviewMuted>
        <PreviewRow><PreviewDone /><span className="flex-1">Catering</span><PreviewTag>2:10 PM</PreviewTag></PreviewRow>
        <PreviewRow><PreviewDone /><span className="flex-1">Lights and sound</span><PreviewTag>1:04 PM</PreviewTag></PreviewRow>
        <PreviewRow><PreviewPending /><span className="flex-1">Florals</span><span className="text-xs font-semibold text-attention">Expected 3:00 PM</span></PreviewRow>
      </PreviewCard>
    </PreviewPhone>
  );
}
