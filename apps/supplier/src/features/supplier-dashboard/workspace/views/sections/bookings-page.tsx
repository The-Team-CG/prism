"use client";

import Link from "next/link";
import { BadgeCheck, Clock3, Wallet } from "lucide-react";
import type { PrismAuthenticatedSession, PrismSupplierWorkflowWorkspace } from "@prism/types";
import { formatPortalDate, formatPortalDateTime, manilaDateKey } from "@prism/ui/format-date";
import { CountdownPill, EventCard, EventCardFooter, EventCardGrid, EventCardHeader, EventCover, MoneyBar, StepProgress } from "@prism/ui/event-cards";
import { formatPeso } from "@prism/ui/payment-track";
import { useEventCoverUrl } from "../../view-models/use-event-cover-url";
import { bookingCardFacts, orderBookingCards, type BookingCardFacts } from "../../model/booking-cards";
import { Button } from "@prism/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import { supplierBookingPageHref, type PrismSupplierQuoteRequest, type PrismSupplierReadinessBoard } from "../../model/supplier-workspace-types";
import type { BookingHandlers } from "./booking-steps";
import { Card, CardBody } from "./shell-ui";

/** The card's button: a one-tap step does itself; anything with a form opens the booking. */
function NextStepButton({ card, onQuick }: { card: BookingCardFacts; onQuick: (card: BookingCardFacts) => void }) {
  const quick = card.quickAction;
  if (quick) {
    return (
      <Button type="button" size="sm" className="relative z-10 ml-auto shrink-0 rounded-md" onClick={() => onQuick(card)}>
        {quick.kind === "confirm-assignment" ? "Confirm booking" : "Acknowledge schedule"}
      </Button>
    );
  }
  return (
    <Button asChild size="sm" variant={card.yourTurn ? "default" : "outline"} className="relative z-10 ml-auto shrink-0 rounded-md">
      <Link href={supplierBookingPageHref(card.request.id)}>{card.yourTurn ? "Do it" : "View"}</Link>
    </Button>
  );
}

/** When and where to arrive, and the next payout: the two things a supplier checks most. */
function BookingFacts({ card }: { card: BookingCardFacts }) {
  if (!card.arrival && !card.nextPayout) return null;
  return (
    <ul className="grid gap-1 text-xs text-muted-foreground">
      {card.arrival ? (
        <li className="flex items-start gap-1.5"><Clock3 aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0">Arrive {formatPortalDateTime(card.arrival.at)}{card.arrival.location ? ` · ${card.arrival.location}` : ""}</span></li>
      ) : null}
      {card.nextPayout ? (
        <li className="flex items-start gap-1.5"><Wallet aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>Next payout {formatPeso(card.nextPayout.amount)}{card.nextPayout.dueDate ? ` on ${formatPortalDate(card.nextPayout.dueDate)}` : ""}</span></li>
      ) : null}
    </ul>
  );
}

/**
 * The card's cover with the countdown pinned to its corner, so the title row keeps the card's full width and an
 * event name reads on one or two lines instead of three.
 */
function CoverWithCountdown({ card, coverUrl, todayKey }: { card: BookingCardFacts; coverUrl: string | null | undefined; todayKey: string }) {
  return (
    <div className="relative">
      <EventCover eventType={card.eventType} imageUrl={coverUrl} small={card.done} />
      {card.eventDate && !card.done ? <span className="absolute right-3 top-3"><CountdownPill date={card.eventDate} todayKey={todayKey} /></span> : null}
    </div>
  );
}

function BookingCard({ card, todayKey, onQuick }: { card: BookingCardFacts; todayKey: string; onQuick: (card: BookingCardFacts) => void }) {
  const { request, next, steps, money } = card;
  const coverUrl = useEventCoverUrl(request.eventId, card.coverObjectId);
  return (
    <EventCard urgent={card.urgent} compact={card.done} cover={<CoverWithCountdown card={card} coverUrl={coverUrl} todayKey={todayKey} />}>
      <EventCardHeader
        onCover
        date={card.eventDate ?? ""}
        title={card.eventName}
        href={supplierBookingPageHref(request.id)}
        link={Link}
        details={request.category}
        muted={card.done}
      />
      {card.done ? null : (
        <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${card.yourTurn ? "bg-primary-soft" : "bg-muted"}`}>
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">{next.owner}</p>
            <p className="font-semibold text-foreground">{next.title}</p>
          </div>
          <NextStepButton card={card} onQuick={onQuick} />
        </div>
      )}
      {card.done ? null : <BookingFacts card={card} />}
      {card.done ? null : <StepProgress done={steps.done} total={steps.total} />}
      {money ? <EventCardFooter><MoneyBar billed={money.billed} paid={money.released} verb="released" /></EventCardFooter> : null}
    </EventCard>
  );
}

function BookingSection({ id, title, cards, todayKey, onQuick }: { id: string; title: string; cards: BookingCardFacts[]; todayKey: string; onQuick: (card: BookingCardFacts) => void }) {
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id} className="flex items-baseline gap-2 text-base font-semibold text-foreground">{title}<span className="text-sm font-normal tabular-nums text-muted-foreground">{cards.length}</span></h2>
      <EventCardGrid>{cards.map((card) => <BookingCard key={card.request.id} card={card} todayKey={todayKey} onQuick={onQuick} />)}</EventCardGrid>
    </section>
  );
}

/**
 * Each booking as a card led by its next step, the supplier's own turns first. A booking opens as its own page.
 */
export function BookingsPage({ selectedRequests, readinessBoard, workflowWorkspace, ...handlers }: {
  selectedRequests: PrismSupplierQuoteRequest[];
  readinessBoard: PrismSupplierReadinessBoard | null;
  session: PrismAuthenticatedSession;
  readinessNotes: Record<string, string>;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  statusNotes: Record<string, string>;
  busy: string | null;
} & BookingHandlers) {
  if (!selectedRequests.length) {
    return (
      <Card><CardBody>
        <Empty className="border-0 p-6 md:p-8">
          <EmptyHeader>
            <EmptyMedia variant="icon"><BadgeCheck /></EmptyMedia>
            <EmptyTitle>No active bookings.</EmptyTitle>
            <EmptyDescription>When PMCM selects your quote, the booking appears here for handoff.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </CardBody></Card>
    );
  }
  const todayKey = manilaDateKey();
  const cards = selectedRequests.map((req) => bookingCardFacts(req, readinessBoard?.items.find((item) => item.requestId === req.id), workflowWorkspace?.payables ?? [], todayKey));
  const { yours, others, done } = orderBookingCards(cards);
  const quick = (card: BookingCardFacts) => {
    if (card.quickAction?.kind === "confirm-assignment") handlers.onConfirmAssignment(card.request);
    if (card.quickAction?.kind === "acknowledge-schedule") handlers.onAcknowledgeSchedule(card.request.id, card.quickAction.revision);
  };
  return (
    <div className="grid gap-6">
      <BookingSection id="bookings-yours" title="Needs you" cards={yours} todayKey={todayKey} onQuick={quick} />
      <BookingSection id="bookings-others" title={yours.length ? "Other bookings" : "Bookings"} cards={others} todayKey={todayKey} onQuick={quick} />
      <BookingSection id="bookings-done" title="Done" cards={done} todayKey={todayKey} onQuick={quick} />
    </div>
  );
}
