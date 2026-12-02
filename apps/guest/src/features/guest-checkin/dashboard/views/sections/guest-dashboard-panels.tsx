"use client";

import { useRef, useState } from "react";
import { CalendarPlus, Check, CheckCircle2, Hash, Heart, ImagePlus, MapPin, Star, X } from "lucide-react";
import type { PrismGuestProgramme, PrismGuestSession } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Input } from "@prism/ui/components/input";
import { Textarea } from "@prism/ui/components/textarea";
import { ConfettiBurst } from "@prism/ui/event-games";
import { JourneyTrack } from "@prism/ui/event-page";
import { formatPortalTime } from "@prism/ui/format-date";
import { DateTile } from "@prism/ui/overlay";
import { cn } from "@/app/components/ui/utils";
import { GameTile } from "@/features/event-games/tiles/views/game-tile";
import { useEventGameLobbyViewModel } from "@/features/event-games/lobby/view-models/use-event-game-lobby-view-model";
import {
  formatArrivalTime,
  formatPassDate,
  guestCalendarFile,
  guestCountdownParts,
  programmeMoment,
  venueDirectionsUrl,
} from "../../model/guest-dashboard-rules";
import type { useGuestDashboardViewModel } from "../../view-models/use-guest-dashboard-view-model";

type GuestDashboardVm = ReturnType<typeof useGuestDashboardViewModel>;

const CARD = "rounded-3xl border border-border bg-card shadow-[0_1px_0_var(--border),0_14px_40px_rgba(40,10,30,0.08)]";
const CHUNKY = "h-12 rounded-xl text-base font-semibold";

function firstName(name?: string): string | undefined {
  return name?.trim().split(/\s+/)[0] || undefined;
}

function downloadCalendarFile(session: PrismGuestSession) {
  const url = URL.createObjectURL(new Blob([guestCalendarFile(session)], { type: "text/calendar" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${session.eventName.replace(/[^\w -]+/g, "").trim() || "event"}.ics`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function CountdownPart({ value, label }: { value: number; label: string }) {
  return (
    <span className="grid min-w-14 justify-items-center rounded-2xl bg-muted px-2.5 py-2">
      <span className="font-heading text-2xl font-bold leading-none tabular-nums text-foreground">{String(value).padStart(2, "0")}</span>
      <span className="mt-1 text-[10px] font-semibold text-muted-foreground">{label}</span>
    </span>
  );
}

/**
 * Before the day: the invitation. Who invited you and the event, large; the ticket with when and where; how long until
 * the doors open; and Directions and Add to calendar. Check-in opens on the day.
 */
export function GuestInvitation({ session }: { session: PrismGuestSession }) {
  const start = formatArrivalTime(session.startTime);
  const countdown = guestCountdownParts(session);
  return (
    <section id="event-details" aria-label="Your event pass" className="grid gap-4">
      <div className="grid gap-2">
        <p className="text-sm font-semibold text-muted-foreground">You&apos;re invited by {session.clientName}</p>
        <h1 className="font-heading text-[40px] font-semibold leading-[1.02] tracking-tight text-balance text-foreground lg:text-[52px]">{session.eventName}</h1>
      </div>
      <div className={cn(CARD, "overflow-hidden")}>
        <dl className="grid gap-4 px-6 py-5">
          <div><dt className="text-xs font-semibold text-muted-foreground">When</dt><dd className="text-lg font-semibold text-foreground">{formatPassDate(session.eventDate)}{start ? ` · ${start}` : ""}</dd></div>
          <div><dt className="text-xs font-semibold text-muted-foreground">Where</dt><dd className="text-lg font-semibold text-foreground">{session.venue ?? "Venue to follow"}</dd></div>
        </dl>
        <div className="relative flex flex-wrap items-center gap-3 border-t-2 border-dashed border-border px-6 py-4">
          <span aria-hidden className="absolute -left-3.5 -top-3.5 size-7 rounded-full bg-background" />
          <span aria-hidden className="absolute -right-3.5 -top-3.5 size-7 rounded-full bg-background" />
          <DateTile date={session.eventDate.slice(0, 10)} />
          {countdown ? (
            <div className="flex gap-1.5" aria-label={`${countdown.days} days, ${countdown.hours} hours and ${countdown.minutes} minutes to go`}>
              <CountdownPart value={countdown.days} label="DAYS" />
              <CountdownPart value={countdown.hours} label="HRS" />
              <CountdownPart value={countdown.minutes} label="MIN" />
            </div>
          ) : null}
          <p className="basis-full text-xs font-semibold text-muted-foreground">Check-in opens on the day. Show this pass at the door.</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {session.venue ? (
          <Button asChild variant="outline" className="h-11 rounded-xl bg-card font-semibold">
            <a href={venueDirectionsUrl(session.venue)} target="_blank" rel="noreferrer"><MapPin className="size-4" aria-hidden /> Directions</a>
          </Button>
        ) : null}
        <Button type="button" variant="outline" className={cn("h-11 rounded-xl bg-card font-semibold", !session.venue && "col-span-2")} onClick={() => downloadCalendarFile(session)}>
          <CalendarPlus className="size-4" aria-hidden /> Add to calendar
        </Button>
      </div>
    </section>
  );
}

/** The host's live game, one tap away: the PIN screen. Ink, like every live surface. */
function HostGameRow({ eventSlug }: { eventSlug?: string }) {
  const href = eventSlug ? `/games/join?eventSlug=${encodeURIComponent(eventSlug)}` : "/games/join";
  return (
    <a href={href} className="flex items-center gap-3 rounded-3xl bg-ink px-4 py-3.5 text-ink-foreground transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/12"><Hash className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Host has a PIN on screen?</span>
        <span className="block text-sm text-ink-foreground/70">Join the live game</span>
      </span>
      <span className="rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-ink">Enter PIN</span>
    </a>
  );
}

/** The event's games, from its lobby: a tile each with Play, the first one filled, and the host's game under them. */
function LobbyGames({ eventSlug, title, row }: { eventSlug: string; title: string; row: boolean }) {
  const vm = useEventGameLobbyViewModel(eventSlug);
  const games = vm.lobby?.games ?? [];
  return (
    <section aria-labelledby="pass-games" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex items-baseline gap-2">
        <h2 id="pass-games" className="font-heading text-xl font-semibold tracking-tight text-foreground">{title}</h2>
        {games.length ? <span className="text-sm text-muted-foreground">{games.length} {games.length === 1 ? "game" : "games"}</span> : null}
      </div>
      {vm.error ? <p role="alert" className="text-sm text-danger">{vm.error}</p> : null}
      {games.length ? (
        <ul className={cn("grid grid-cols-[minmax(0,1fr)] gap-3", !row && "sm:grid-cols-2")}>
          {games.map((game, index) => (
            <GameTile key={game.id} game={game} filled={index === 0} busy={Boolean(vm.startingGameId)} row={row} onPlay={() => void vm.startGame(game.id)} />
          ))}
        </ul>
      ) : null}
      <HostGameRow eventSlug={eventSlug} />
    </section>
  );
}

/** "Play while you wait": the event's games when PMCM has opened a lobby, otherwise just the host's PIN. */
export function GuestPassGames({ session, title = "Play while you wait", row = false }: { session: PrismGuestSession; title?: string; row?: boolean }) {
  if (!session.gamesLobbySlug) {
    return (
      <section aria-labelledby="pass-games" className="grid gap-3">
        <h2 id="pass-games" className="font-heading text-xl font-semibold tracking-tight text-foreground">{title}</h2>
        <HostGameRow />
      </section>
    );
  }
  return <LobbyGames eventSlug={session.gamesLobbySlug} title={title} row={row} />;
}

function CheckInConsent({ vm }: { vm: GuestDashboardVm }) {
  return (
    <label className="flex items-start gap-3 text-sm leading-5 text-muted-foreground">
      <input type="checkbox" checked={vm.checkInConsentAccepted} onChange={(event) => vm.setCheckInConsentAccepted(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
      <span>
        {vm.checkInMode === "headcount" ? "PMCM may count me for the event headcount." : "PMCM may record my name and check-in time for registration."}{" "}
        <a href="/privacy" className="font-semibold text-foreground underline underline-offset-2">Privacy</a>
      </span>
    </label>
  );
}

/** What is still missing, said under the button instead of leaving it disabled without a reason. */
function checkInGuidance(vm: GuestDashboardVm): string | null {
  if (vm.canCheckIn || vm.busy) return null;
  if (vm.checkInMode === "name_search" && !vm.checkInGuestName.trim()) return "Type your name, then tick the line above.";
  return "Tick the line above to check in.";
}

/** On the day: one name field, one consent line and one button. Checking in without a name is a quieter choice. */
export function GuestCheckInForm({ vm }: { vm: GuestDashboardVm }) {
  const named = vm.checkInMode === "name_search";
  const guidance = checkInGuidance(vm);
  return (
    <section id="check-in" aria-labelledby="check-in-title" className="grid gap-5">
      <div className="grid gap-1">
        <h2 id="check-in-title" className="font-heading text-[34px] font-semibold leading-tight tracking-tight text-foreground">Check in</h2>
        <p className="text-[15px] text-muted-foreground">{named ? "Type the name on your invitation. Registration does the rest." : "You're counted as one guest, without your name."}</p>
      </div>
      {named ? (
        <label htmlFor="guest-check-in-name" className="grid gap-1.5 text-sm font-semibold">
          Your name
          <Input id="guest-check-in-name" className="h-14 rounded-2xl text-lg" value={vm.checkInGuestName} onChange={(event) => vm.setCheckInGuestName(event.target.value)} autoComplete="name" placeholder="As on your invitation" />
        </label>
      ) : null}
      <CheckInConsent vm={vm} />
      <div className="grid gap-2">
        <Button aria-describedby={guidance ? "check-in-guidance" : undefined} disabled={!vm.canCheckIn} onClick={() => void vm.checkIn()} className="h-14 w-full rounded-2xl text-lg font-semibold">
          {vm.busy === "check-in" ? "Checking you in…" : "Check me in"}
        </Button>
        {guidance ? <p id="check-in-guidance" className="text-center text-sm text-muted-foreground">{guidance}</p> : null}
      </div>
      <p className="text-center text-sm text-muted-foreground">
        {named ? "Rather not give your name? " : "Want your name on the list? "}
        <button type="button" onClick={() => vm.setCheckInMode(named ? "headcount" : "name_search")} className="min-h-11 font-semibold text-primary hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {named ? "Check in without it" : "Use my name"}
        </button>
      </p>
    </section>
  );
}

/** The moment check-in went: a green check, the guest's name, and when, with confetti once. */
export function GuestYoureIn({ session }: { session: PrismGuestSession }) {
  const sentAt = session.checkInSentAt ? formatPortalTime(session.checkInSentAt, "") : "";
  const name = firstName(session.checkInName);
  return (
    <section role="status" aria-label="Check-in" className={cn(CARD, "relative flex flex-col items-center gap-4 overflow-hidden px-6 py-8 text-center sm:flex-row sm:gap-7 sm:px-9 sm:text-left")}>
      <ConfettiBurst />
      <span aria-hidden className="grid size-24 shrink-0 place-items-center rounded-full bg-success text-white shadow-[0_0_0_12px_var(--success-soft)] sm:size-28">
        <Check className="size-12 sm:size-14" strokeWidth={3.5} />
      </span>
      <div className="grid gap-1.5">
        <h1 className="font-heading text-[34px] font-semibold leading-none tracking-tight text-foreground sm:text-[56px]">{name ? `You're in, ${name}!` : "You're in!"}</h1>
        <p className="text-base font-medium text-muted-foreground">Checked in{sentAt ? ` at ${sentAt}` : ""} · show this screen if registration asks</p>
      </div>
    </section>
  );
}

function clockText(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

type Segment = NonNullable<ReturnType<typeof programmeMoment>["now"]>;

/** "On now · Ballroom · 7:00 PM – 8:00 PM", or Up next before it starts. */
function nowLine(now: Segment | undefined): string {
  if (!now) return "Up next";
  return [`On now${now.location ? ` · ${now.location}` : ""}`, `${formatPortalTime(now.plannedStartAt, "")} – ${formatPortalTime(now.plannedEndAt, "")}`].join(" · ");
}

/** What follows the segment on now, or when the next one starts and where. */
function FollowingLine({ now, next }: { now: Segment | undefined; next: Segment | undefined }) {
  if (!next) return null;
  if (now) return <p className="text-sm text-ink-foreground/75">Next at {formatPortalTime(next.plannedStartAt, "")} · {next.title}</p>;
  return <p className="text-sm text-ink-foreground/75">Starts at {formatPortalTime(next.plannedStartAt, "")}{next.location ? ` · ${next.location}` : ""}</p>;
}

function TimeLeft({ secondsRemaining }: { secondsRemaining: number | undefined }) {
  if (secondsRemaining === undefined) return null;
  return (
    <div className="grid justify-items-end gap-1">
      <p className="text-2xl font-bold leading-none tabular-nums sm:text-3xl">{clockText(secondsRemaining)}</p>
      <p className="text-xs text-ink-foreground/65">left</p>
    </div>
  );
}

/**
 * What is on now, the same dark live card coordinators see: the segment, how far through it is, the time left, and
 * what follows. Under it the day as the shared bar track. Nothing shows until PMCM publishes a programme.
 */
export function GuestWhatsOn({ programme }: { programme: PrismGuestProgramme | null }) {
  const moment = programmeMoment(programme);
  if (!moment.window.length) return null;
  const { now, next, secondsRemaining, progress } = moment;
  return (
    <section aria-label="What's on" className={cn(CARD, "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 p-4 sm:p-5")}>
      <div className="flex items-center gap-5 rounded-2xl bg-ink px-5 py-4 text-ink-foreground">
        <div className="grid min-w-0 flex-1 gap-2">
          <p className="text-xs text-ink-foreground/65">{nowLine(now)}</p>
          <h2 className="text-lg font-semibold leading-tight sm:text-xl">{(now ?? next)?.title ?? "Programme finished"}</h2>
          {now && progress !== undefined ? (
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-foreground/15" aria-hidden>
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, progress * 100)}%` }} />
            </div>
          ) : null}
          <FollowingLine now={now} next={next} />
        </div>
        <TimeLeft secondsRemaining={secondsRemaining} />
      </div>
      <JourneyTrack
        bare
        label="Today's programme"
        steps={moment.window.map((segment) => ({ id: segment.id, label: formatPortalTime(segment.plannedStartAt, ""), note: segment.title, state: segment.state, progress: segment.state === "current" ? progress : undefined }))}
      />
    </section>
  );
}

const RATING_WORDS = ["", "Not great", "Okay", "Good", "Great night!", "Unforgettable!"];

/** Big stars to tap, one comment, an optional photo or video, the name from check-in, one consent line, and Send. */
export function GuestFeedbackForm({ vm }: { vm: GuestDashboardVm }) {
  const [editingName, setEditingName] = useState(!vm.feedbackGuestName);
  const fileInput = useRef<HTMLInputElement>(null);
  const rating = Number(vm.feedbackRating);
  return (
    <form onSubmit={(event) => void vm.submitFeedback(event)} aria-labelledby="feedback-title" className="grid gap-5">
      <h2 id="feedback-title" className="font-heading text-[32px] font-semibold leading-tight tracking-tight text-foreground">How was the night?</h2>
      <fieldset className="grid gap-2">
        <legend className="sr-only">Rating</legend>
        <div className="flex gap-2.5">
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className={cn("grid size-14 cursor-pointer place-items-center rounded-2xl border-2 bg-card text-attention shadow-[0_4px_0_var(--border)] transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary sm:size-16", value <= rating ? "border-[#f5cf55] bg-[#fff6d6] shadow-[0_4px_0_#f0c63a]" : "border-border")}>
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => vm.setFeedbackRating(String(value))} aria-label={`${value} ${value === 1 ? "star" : "stars"}`} className="sr-only" />
              <Star aria-hidden className={cn("size-7", value <= rating && "fill-[#f5b800] text-[#f5b800]")} />
            </label>
          ))}
        </div>
        {rating ? <p className="text-sm font-semibold text-primary">{RATING_WORDS[rating]}</p> : null}
      </fieldset>
      <label className="grid gap-1.5">
        <span className="sr-only">What stood out?</span>
        <Textarea value={vm.feedbackComment} maxLength={500} onChange={(event) => vm.setFeedbackComment(event.target.value)} placeholder="What stood out? (optional)" className="min-h-28 rounded-2xl text-base" />
      </label>
      <div>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,video/mp4,video/quicktime" onChange={(event) => vm.setFeedbackMedia(event.target.files?.[0] ?? null)} className="sr-only" aria-label="Add a photo or video" />
        {vm.feedbackMedia ? (
          <p className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-semibold">
            <ImagePlus className="size-5 text-muted-foreground" aria-hidden /><span className="min-w-0 flex-1 truncate">{vm.feedbackMedia.name}</span>
            <button type="button" aria-label="Remove the photo or video" onClick={() => { vm.setFeedbackMedia(null); if (fileInput.current) fileInput.current.value = ""; }} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
          </p>
        ) : (
          <button type="button" onClick={() => fileInput.current?.click()} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-border px-4 py-3.5 text-left text-sm font-semibold text-muted-foreground hover:border-primary/40 hover:text-foreground">
            <ImagePlus className="size-5" aria-hidden />Add a photo or video<span className="ml-auto text-xs font-normal">optional · up to 100 MB</span>
          </button>
        )}
      </div>
      {editingName ? (
        <label className="grid gap-1.5 text-sm font-semibold">
          Your name
          <Input value={vm.feedbackGuestName} onChange={(event) => vm.setFeedbackGuestName(event.target.value)} autoComplete="name" placeholder="Your name" className="h-12 rounded-xl text-base" />
        </label>
      ) : null}
      <label className="flex items-start gap-3 text-sm leading-5 text-muted-foreground">
        <input type="checkbox" checked={vm.feedbackConsentAccepted} onChange={(event) => vm.setFeedbackConsentAccepted(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
        <span>
          {editingName ? null : <>As <b className="text-foreground">{vm.feedbackGuestName}</b> (<button type="button" onClick={() => setEditingName(true)} className="font-semibold text-primary">change</button>). </>}
          PMCM may keep my rating, comment and photo for review. Nothing is published without it.
        </span>
      </label>
      <Button type="submit" disabled={!vm.canSubmitFeedback} className={cn(CHUNKY, "h-14 w-full rounded-2xl text-lg")}>{vm.busy === "feedback" ? "Sending…" : "Send feedback"}</Button>
    </form>
  );
}

/** After sending: thanks by name, what happens to it, and a quiet way to withdraw. */
export function GuestFeedbackThanks({ vm }: { vm: GuestDashboardVm }) {
  const name = firstName(vm.feedbackGuestName) ?? firstName(vm.session?.checkInName);
  return (
    <section role="status" className="grid justify-items-center gap-3 py-6 text-center">
      <span aria-hidden className="grid size-20 place-items-center rounded-full bg-success text-white shadow-[0_0_0_12px_var(--success-soft)]"><Heart className="size-9" strokeWidth={2.5} /></span>
      <h2 className="font-heading text-[32px] font-semibold leading-tight tracking-tight text-foreground">{name ? `Thanks, ${name}` : "Thank you"}</h2>
      <p className="text-[15px] text-muted-foreground">Your feedback is with PMCM. Nothing is published without their review.</p>
      {vm.canWithdrawFeedbackConsent ? (
        <button type="button" disabled={Boolean(vm.busy)} onClick={() => void vm.withdrawFeedbackConsent()} className="mt-2 min-h-11 text-sm font-semibold text-primary hover:text-primary/80 disabled:opacity-50">
          Withdraw my feedback
        </button>
      ) : null}
    </section>
  );
}

/** Once feedback has closed: thanks, and the games still open. */
export function GuestEventEnded() {
  return (
    <p className="flex items-center gap-2 text-[15px] text-muted-foreground"><CheckCircle2 className="size-5 text-success" aria-hidden />This event has ended. Thank you for coming.</p>
  );
}

