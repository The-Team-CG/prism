"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, CircleCheck, Mail, MessageSquareText, Phone, Radio, Send } from "lucide-react";
import { EventCover, dateTileParts } from "@prism/ui/event-cards";
import type { PrismClientActionCenter, PrismEvent } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { OverlayIcon, type OverlayTone } from "@prism/ui/overlay";
import { PrismEmptyLine, PrismSection } from "@prism/ui/page-blocks";
import { cn } from "@/app/components/ui/utils";
import { clientEventStage } from "../../../shared/client-event-hero";
import { useEventCoverUrl } from "../../../events/view-models/use-event-cover-url";
import type { ClientDashboardAction } from "../../../workspace/shared";
import { clientActionRowTone, dueState, eventCountdown, isPastClientEvent, orderClientActionsByUrgency, orderClientEvents } from "../../model/client-home-summary";

/** To-dos shown before "N more". */
const TODO_SHOWN = 5;
/** Event cards on Home; the Events page has the rest. */
const EVENTS_SHOWN = 4;

const ROW_TONE: Record<ReturnType<typeof clientActionRowTone>, OverlayTone> = { urgent: "danger", attention: "warning", neutral: "info", done: "success" };
const DUE_TEXT: Record<ReturnType<typeof clientActionRowTone>, string> = { urgent: "font-semibold text-danger", attention: "font-semibold text-attention", neutral: "text-muted-foreground", done: "text-success" };

/**
 * Everything the client owes across their events, most urgent first, one line each with its event and the one
 * action that does it. News (a billing statement issued, a notice) belongs in Notifications, not here.
 */
export function ClientHomeTodo({ actionCenter, actions, runClientAction, loadFailed = false, todayKey }: {
  actionCenter: PrismClientActionCenter | null;
  /** The client's own actions across events. */
  actions: ClientDashboardAction[];
  runClientAction: (action: ClientDashboardAction) => void;
  loadFailed?: boolean;
  todayKey: string;
}) {
  const [all, setAll] = useState(false);
  if (loadFailed && !actionCenter) {
    return <p role="status" className="rounded-lg bg-attention-soft px-4 py-3 text-sm text-attention">We could not load your event updates. Refresh the page to try again.</p>;
  }
  if (!actionCenter) return null;
  const owed = orderClientActionsByUrgency(actions.filter((action) => action.stage === "needs_client"));
  const waiting = actions.filter((action) => action.stage === "with_pmcm").length;
  if (owed.length === 0) {
    return (
      <section className="flex items-center gap-4 rounded-2xl border border-border bg-card px-5 py-4">
        <OverlayIcon icon={CircleCheck} tone="success" />
        <div><h2 className="text-base font-semibold text-foreground">You're all caught up</h2><p className="text-sm text-muted-foreground">{waiting ? `PMCM is working on ${waiting} ${waiting === 1 ? "thing" : "things"} for you.` : "PMCM will tell you when something needs you."}</p></div>
      </section>
    );
  }
  const shown = all ? owed : owed.slice(0, TODO_SHOWN);
  return (
    <section aria-labelledby="home-todo" className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-baseline gap-3 border-b border-border px-5 py-3 max-sm:px-4">
        <h2 id="home-todo" className="text-base font-semibold text-foreground">To do</h2>
        <span className="text-xs text-muted-foreground">{owed.length}</span>
        {waiting ? <span className="ml-auto text-xs text-muted-foreground">PMCM is working on {waiting}</span> : null}
      </div>
      <ul>
        {shown.map((action) => {
          const tone = clientActionRowTone(action);
          const due = dueState(action.dueAt, todayKey);
          return (
            <li key={action.id} className="flex items-center gap-3 border-b border-border px-5 py-3 last:border-b-0 max-sm:px-4">
              <OverlayIcon icon={action.icon} tone={ROW_TONE[tone]} className="size-9 rounded-lg [&>svg]:size-4" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{action.title}</p>
                <p className="truncate text-xs text-muted-foreground">{action.eventName ?? action.description}</p>
              </div>
              {due ? <span className={cn("shrink-0 text-xs max-sm:hidden", DUE_TEXT[due.tone])}>{due.label}</span> : null}
              <Button type="button" size="sm" variant={tone === "urgent" ? "default" : "outline"} className="shrink-0" onClick={() => runClientAction(action)}>{action.ctaLabel}</Button>
            </li>
          );
        })}
      </ul>
      {owed.length > shown.length ? (
        <button type="button" onClick={() => setAll(true)} className="w-full border-t border-border px-5 py-2.5 text-left text-sm font-medium text-primary hover:bg-muted/40">{owed.length - shown.length} more</button>
      ) : null}
    </section>
  );
}

/** One event as a card: its cover, date, name, when and stage, and its next step (or that it is on, or waiting on PMCM). */
function HomeEventCard({ event, next, todayKey, href, onOpen }: { event: PrismEvent; next?: ClientDashboardAction; todayKey: string; href: string; onOpen: () => void }) {
  const coverUrl = useEventCoverUrl(event.id, event.coverObjectId);
  const tile = dateTileParts(event.eventDate);
  const stage = clientEventStage(event);
  const live = event.status === "event_day";
  return (
    <li>
      <Link href={href} onClick={onOpen} className="block h-full overflow-hidden rounded-2xl border border-border bg-card outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring">
        <EventCover eventType={event.eventType} imageUrl={coverUrl} className="h-20" />
        <div className="px-4 pb-4">
          <span className="relative z-10 -mt-6 grid size-12 place-items-center rounded-xl bg-card text-center leading-none shadow-md ring-1 ring-black/5">
            <span><span className="block text-[10px] font-bold text-primary">{tile?.month ?? "TBC"}</span><span className="block font-heading text-lg font-bold text-foreground">{tile?.day ?? "–"}</span></span>
          </span>
          <p className="mt-2 truncate text-sm font-semibold text-foreground" title={event.eventName}>{event.eventName}</p>
          <p className="truncate text-xs text-muted-foreground">{[eventCountdown(event, todayKey), stage.label].filter(Boolean).join(" · ")}</p>
          <p className={cn("mt-2 flex items-center gap-1.5 truncate text-xs font-semibold", live ? "text-success" : next ? "text-attention" : "text-success")}>
            {live ? <><Radio aria-hidden className="size-3.5" />Happening now</> : next ? <><next.icon aria-hidden className="size-3.5 shrink-0" /><span className="truncate">{next.title}</span></> : <><CircleCheck aria-hidden className="size-3.5" />Nothing needs you</>}
          </p>
        </div>
      </Link>
    </li>
  );
}

/** The client's upcoming events as cards, each with its own next step; past events are one link away. */
export function ClientHomeEvents({ events, actions, viewAllHref, requestHref, eventHref, onOpen, todayKey }: {
  events: PrismEvent[];
  actions: ClientDashboardAction[];
  viewAllHref: string;
  requestHref: string;
  eventHref: (eventId: string) => string;
  /** Records the chosen event before its link navigates. */
  onOpen: (eventId: string) => void;
  todayKey: string;
}) {
  if (events.length === 0) {
    return (
      <PrismSection id="client-home-events" title="Your events">
        <PrismEmptyLine icon={CalendarDays} action={<Button asChild size="sm"><Link href={requestHref}><Send className="size-4" /> Plan a new event</Link></Button>}>
          No events yet. Tell PMCM about your event and they will reply with a briefing and proposal.
        </PrismEmptyLine>
      </PrismSection>
    );
  }
  const ordered = orderClientEvents(events);
  const upcoming = ordered.filter((event) => !isPastClientEvent(event));
  const pastCount = ordered.length - upcoming.length;
  const owed = orderClientActionsByUrgency(actions.filter((action) => action.stage === "needs_client"));
  return (
    // Pinned columns: a long event name truncates in its card instead of widening the page past a phone.
    <section aria-labelledby="client-home-events" className="grid min-w-0 grid-cols-1 gap-3">
      <div className="flex items-baseline gap-3">
        <h2 id="client-home-events" className="text-base font-semibold text-foreground">Your events</h2>
        <span className="text-xs text-muted-foreground">{upcoming.length} coming up</span>
        <Link href={viewAllHref} className="ml-auto text-sm font-medium text-primary hover:text-primary/80">All events</Link>
      </div>
      {upcoming.length ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {upcoming.slice(0, EVENTS_SHOWN).map((event) => (
            <HomeEventCard key={event.id} event={event} next={owed.find((action) => action.eventId === event.id)} todayKey={todayKey} href={eventHref(event.id)} onOpen={() => onOpen(event.id)} />
          ))}
        </ul>
      ) : null}
      {pastCount ? (
        <p className="text-sm text-muted-foreground">
          <Link href={`${viewAllHref}/completed`} className="font-medium text-primary hover:text-primary/80">{pastCount === 1 ? "1 past event" : `${pastCount} past events`}</Link> on the Events page.
        </p>
      ) : null}
    </section>
  );
}

/**
 * Who the client is working with and how to reach them, as one line. The portal does not name individual staff to
 * clients, so this is the PMCM team: a message link always, email and phone when the deployment sets them.
 */
export function ClientHomeEventTeam({ messagesHref, email, phone }: { messagesHref: string; email?: string; phone?: string }) {
  return (
    <section aria-label="Your event team" className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-5 py-3 max-sm:px-4">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">PM</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">Your event team at PMCM</p>
        <p className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          {email ? <a href={`mailto:${email}`} className="inline-flex items-center gap-1 hover:text-foreground"><Mail aria-hidden className="size-3.5" />{email}</a> : null}
          {phone ? <a href={`tel:${phone}`} className="inline-flex items-center gap-1 hover:text-foreground"><Phone aria-hidden className="size-3.5" />{phone}</a> : null}
          {!email && !phone ? "Questions about any event" : null}
        </p>
      </div>
      <Button asChild variant="outline" size="sm"><Link href={messagesHref}><MessageSquareText className="size-4" /> Message PMCM</Link></Button>
    </section>
  );
}
