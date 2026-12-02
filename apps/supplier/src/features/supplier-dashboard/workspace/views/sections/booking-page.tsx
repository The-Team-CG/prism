"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ClipboardList, MapPin, MessageSquare, UserRound } from "lucide-react";
import type { PrismSupplierQuote, PrismSupplierReadinessBoard, PrismSupplierWorkflowWorkspace } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { EventPageCard, EventPageHeader, JourneyTrack, PaymentProgressCard } from "@prism/ui/event-page";
import { daysUntil, formatPortalDate, formatPortalDateTime, formatPortalTime, manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import { OverlayIcon } from "@prism/ui/overlay";
import { formatPeso } from "@prism/ui/payment-track";
import { useEventCoverUrl } from "../../view-models/use-event-cover-url";
import { bookingCardFacts, type BookingCardFacts } from "../../model/booking-cards";
import { supplierBookingJourney } from "../../model/booking-journey";
import { supplierSectionHref, type PrismSupplierQuoteRequest } from "../../model/supplier-workspace-types";
import { canWithdrawFromBooking } from "../../model/supplier-workspace-rules";
import { BookingSteps, type BookingHandlers } from "./booking-steps";
import { WithdrawBookingDialog } from "./withdraw-booking-dialog";

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const OPEN_TASK = new Set(["open", "in_progress", "changes_requested"]);

/** Getting ready, counted: each schedule acknowledged and task submitted, out of those plus confirming readiness. */
function readinessProgress(requestId: string, workflow: PrismSupplierWorkflowWorkspace | null) {
  const schedules = (workflow?.schedules ?? []).filter((schedule) => schedule.requestId === requestId);
  const tasks = (workflow?.creativeTasks ?? []).filter((task) => task.requestId === requestId);
  const done = schedules.filter((schedule) => schedule.acknowledgedRevision === schedule.revision).length + tasks.filter((task) => !OPEN_TASK.has(task.status)).length;
  return { done, total: schedules.length + tasks.length + 1 };
}

/** The one next step, with its one-tap action when it needs no form; otherwise its form is open below. */
function NextStep({ card, onQuick }: { card: BookingCardFacts; onQuick: (card: BookingCardFacts) => void }) {
  const quick = card.quickAction;
  return (
    <section aria-label="Your next step" className="flex flex-wrap items-center gap-4 rounded-2xl border border-primary/20 bg-linear-to-r from-primary-soft to-card px-5 py-4">
      <OverlayIcon icon={ClipboardList} tone="primary" className="size-11 rounded-xl bg-card" />
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-xs font-semibold text-primary">{card.done ? "Done" : card.next.owner}</p>
        <p className="text-lg font-semibold text-foreground">{card.done ? "This booking is complete" : card.next.title}</p>
      </div>
      {quick && !card.done ? (
        <Button type="button" onClick={() => onQuick(card)}>{quick.kind === "confirm-assignment" ? "Confirm booking" : "Acknowledge schedule"}</Button>
      ) : null}
    </section>
  );
}

/** When and where to arrive and leave, and the PMCM coordinators the supplier meets there. */
function CallTime({ card, coordinators }: { card: BookingCardFacts; coordinators: string[] }) {
  const schedule = card.arrival;
  return (
    <EventPageCard id="booking-call-time" title="Call time" icon={MapPin} iconTone="info">
      {schedule ? (
        <div className="grid gap-0.5 text-sm">
          <p><span className="font-semibold text-foreground">Arrive {formatPortalDateTime(schedule.at)}</span>{schedule.location ? <span className="text-muted-foreground"> · {schedule.location}</span> : null}</p>
          <p className="font-semibold text-foreground">Leave {formatPortalTime(schedule.leaveAt)}</p>
        </div>
      ) : <p className="text-sm text-muted-foreground">PMCM sets your arrival time once the booking is confirmed.</p>}
      <ul className="mt-3 grid gap-2 border-t border-border pt-3">
        {coordinators.map((name) => (
          <li key={name} className="flex items-center gap-3 text-sm">
            <OverlayIcon icon={UserRound} tone="neutral" className="size-8 rounded-full [&>svg]:size-4" />
            <span className="min-w-0 flex-1"><span className="block font-semibold text-foreground">{name}</span><span className="text-xs text-muted-foreground">PMCM coordinator</span></span>
          </li>
        ))}
        <li><Button asChild size="sm" variant="outline"><Link href={supplierSectionHref("messages")}><MessageSquare className="size-4" />Message PMCM</Link></Button></li>
      </ul>
    </EventPageCard>
  );
}

/** Days to go, Today on the day, nothing once it has passed or without a date. */
function countdownFigure(away: number | null) {
  if (away === null || away < 0) return undefined;
  return away === 0 ? { value: "Today", label: "event day" } : { value: days(away), label: "to go" };
}

function nextPayoutLine(next: BookingCardFacts["nextPayout"]): string {
  if (!next) return "Paid in full";
  return `Next ${formatPeso(next.amount)}${next.dueDate ? ` on ${formatPortalDate(next.dueDate)}` : ""}`;
}

/** What PMCM has released of what it billed, and the next payout; nothing to show until there is a schedule. */
function BookingPayments({ card }: { card: BookingCardFacts }) {
  if (!card.money) {
    return (
      <EventPageCard id="booking-payments" title="Payments">
        <p className="text-sm text-muted-foreground">PMCM adds your payment schedule once the booking is confirmed.</p>
      </EventPageCard>
    );
  }
  return (
    <PaymentProgressCard
      paid={card.money.released}
      total={card.money.billed}
      nextLine={nextPayoutLine(card.nextPayout)}
      action={<Link href={supplierSectionHref("payments")} className="text-sm font-semibold text-primary hover:underline">All payments</Link>}
    />
  );
}

/**
 * One booking as its own page, built from the event page every portal shares: the event's header, the supplier's
 * seven steps as a track, the next step, every step of the booking as one checklist, the call time and the payouts.
 */
export function BookingPage({ bookingId, selectedRequests, quoteByRequest, readinessBoard, workflowWorkspace, readinessNotes, statusNotes, busy, ...handlers }: {
  bookingId: string;
  selectedRequests: PrismSupplierQuoteRequest[];
  quoteByRequest: Map<string, PrismSupplierQuote>;
  readinessBoard: PrismSupplierReadinessBoard | null;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  readinessNotes: Record<string, string>;
  statusNotes: Record<string, string>;
  busy: string | null;
} & BookingHandlers) {
  const [withdrawing, setWithdrawing] = useState(false);
  const request = selectedRequests.find((candidate) => candidate.id === bookingId);
  const readiness = readinessBoard?.items.find((item) => item.requestId === bookingId);
  const coverUrl = useEventCoverUrl(request?.eventId ?? "", readiness?.coverObjectId ?? null);
  const back = (
    <Link href={supplierSectionHref("bookings")} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" />All bookings
    </Link>
  );
  if (!request) {
    return (
      <div className="grid gap-4">
        {back}
        <p className="text-sm text-muted-foreground">This booking isn&apos;t one of yours, or PMCM has not selected you for it.</p>
      </div>
    );
  }
  const todayKey = manilaDateKey();
  const payables = (workflowWorkspace?.payables ?? []).filter((payable) => payable.requestId === request.id);
  const card = bookingCardFacts(request, readiness, workflowWorkspace?.payables ?? [], todayKey);
  const away = card.eventDate ? daysUntil(manilaCalendarKey(card.eventDate), todayKey) : null;
  const coordinators = (readinessBoard?.pmcmContacts ?? []).filter((contact) => contact.eventId === request.eventId).map((contact) => contact.coordinatorName);
  const quote = quoteByRequest.get(request.id);
  const quick = (target: BookingCardFacts) => {
    if (target.quickAction?.kind === "confirm-assignment") handlers.onConfirmAssignment(target.request);
    if (target.quickAction?.kind === "acknowledge-schedule") handlers.onAcknowledgeSchedule(target.request.id, target.quickAction.revision);
  };
  return (
    <div className="@container grid min-w-0 grid-cols-1 gap-5">
      {back}
      <EventPageHeader
        eventName={card.eventName}
        eventDate={card.eventDate ?? ""}
        eventType={card.eventType}
        coverUrl={coverUrl ?? undefined}
        facts={[card.eventDate ? formatPortalDate(card.eventDate) : "Date to be confirmed", card.arrival?.location, request.category].filter(Boolean).join(" · ")}
        figure={countdownFigure(away)}
      />
      <JourneyTrack label="Where this booking is" steps={supplierBookingJourney({ request, quotedAt: quote?.createdAt ?? null, eventDate: card.eventDate, payables, todayKey, readiness: readinessProgress(request.id, workflowWorkspace) })} />
      <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid min-w-0 gap-5">
          <NextStep card={card} onQuick={quick} />
          <EventPageCard id="booking-steps" title="Your booking">
            {request.message ? <p className="mb-2 text-sm text-muted-foreground">{request.message}</p> : null}
            <BookingSteps req={request} workflowWorkspace={workflowWorkspace} readinessNote={readinessNotes[request.id]} statusNote={statusNotes[request.id]} busy={busy} handlers={handlers} />
          </EventPageCard>
        </div>
        <div className="grid min-w-0 gap-5">
          <CallTime card={card} coordinators={coordinators} />
          <BookingPayments card={card} />
          {canWithdrawFromBooking(request) ? (
            <button type="button" onClick={() => setWithdrawing(true)} className="min-h-10 justify-self-start text-sm font-semibold text-danger hover:underline">
              Withdraw from this event
            </button>
          ) : null}
        </div>
      </div>
      <WithdrawBookingDialog req={request} eventName={card.eventName} open={withdrawing} onOpenChange={setWithdrawing} busy={busy} onWithdraw={handlers.onWithdraw} />
    </div>
  );
}
