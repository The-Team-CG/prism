"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, ChevronDown } from "lucide-react";
import type { PrismAuthenticatedSession, PrismSupplierWorkflowWorkspace } from "@prism/types";
import { daysUntil, formatPortalTime, manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import { StepProgress } from "@prism/ui/event-cards";
import { DateTile } from "@prism/ui/overlay";
import { formatPeso } from "@prism/ui/payment-track";
import { Button } from "@prism/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import { cn } from "@/app/components/ui/utils";
import { BOOKING_STAGES, bookingCardFacts, bookingStage, groupBookings, type BookingCardFacts, type BookingGroup, type BookingStage } from "../../model/booking-cards";
import { supplierBookingPageHref, type PrismSupplierQuoteRequest, type PrismSupplierReadinessBoard } from "../../model/supplier-workspace-types";
import type { BookingHandlers } from "./booking-steps";
import { Card, CardBody } from "./shell-ui";

type StageSummary = { count: number; note: string; tone: "primary" | "danger" | "muted" };

/** Each stage's count and the one thing worth knowing about it. */
function stageSummaries(cards: BookingCardFacts[], stageOf: (card: BookingCardFacts) => BookingStage, todayKey: string): Record<BookingStage, StageSummary> {
  const of = (stage: BookingStage) => cards.filter((card) => stageOf(card) === stage);
  const yours = (list: BookingCardFacts[]) => list.filter((card) => card.yourTurn).length;
  const latePayouts = of("paid").filter((card) => card.nextPayout?.dueDate && (daysUntil(manilaCalendarKey(card.nextPayout.dueDate), todayKey) ?? 0) < 0).length;
  const confirm = of("confirm").length;
  const ready = of("ready");
  const today = of("event-day").length;
  return {
    client: { count: of("client").length, note: "PMCM selected you", tone: "muted" },
    confirm: { count: confirm, note: confirm ? "Needs you" : "Nothing to confirm", tone: confirm ? "primary" : "muted" },
    ready: { count: ready.length, note: yours(ready) ? `${yours(ready)} need you` : "On track", tone: yours(ready) ? "primary" : "muted" },
    "event-day": { count: today, note: today ? "Today" : "None today", tone: today ? "primary" : "muted" },
    paid: { count: of("paid").length, note: latePayouts ? `${latePayouts} late` : "Payouts to come", tone: latePayouts ? "danger" : "muted" },
    done: { count: of("done").length, note: "Paid in full", tone: "muted" },
  };
}

/** The six stages as a strip of counts; picking one shows only its bookings, picking it again shows all. */
function StageStrip({ summaries, active, onPick }: { summaries: Record<BookingStage, StageSummary>; active: BookingStage | null; onPick: (stage: BookingStage | null) => void }) {
  return (
    <div role="group" aria-label="Booking stages" className="grid grid-cols-6 gap-2 max-lg:grid-cols-3 max-sm:-mx-4 max-sm:flex max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-1">
      {BOOKING_STAGES.map((stage) => {
        const summary = summaries[stage.id];
        const on = active === stage.id;
        return (
          <button
            key={stage.id}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(on ? null : stage.id)}
            className={cn("grid shrink-0 gap-0.5 rounded-xl border max-sm:min-w-36 bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", on ? "border-primary bg-primary-soft shadow-[inset_0_0_0_1px_var(--primary)]" : "border-border")}
          >
            <span className="truncate text-xs text-muted-foreground">{stage.label}</span>
            <span className="font-heading text-xl font-bold tabular-nums text-foreground">{summary.count}</span>
            <span className={cn("truncate text-xs", summary.tone === "primary" ? "text-primary" : summary.tone === "danger" ? "text-danger" : "text-muted-foreground")}>{summary.note}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The row's one button: a quick step from the list, or open the booking (filled when it is the supplier's turn). */
function BookingRowAction({ card, href, onQuick }: { card: BookingCardFacts; href: string; onQuick: (card: BookingCardFacts) => void }) {
  const quick = card.quickAction;
  if (quick && !card.done) {
    return <Button type="button" size="sm" onClick={() => onQuick(card)}>{quick.kind === "confirm-assignment" ? "Confirm booking" : "Acknowledge schedule"}</Button>;
  }
  return <Button asChild size="sm" variant={card.yourTurn ? "default" : "outline"}><Link href={href} aria-label={`Open ${card.eventName}`}>{card.yourTurn ? "Do it" : "Open"}</Link></Button>;
}

/** One booking: when, what and where, its next step with steps done, what PMCM has paid, and one button. */
function BookingRow({ card, onQuick }: { card: BookingCardFacts; onQuick: (card: BookingCardFacts) => void }) {
  const href = supplierBookingPageHref(card.request.id);
  const where = card.arrival ? `Arrive ${formatPortalTime(card.arrival.at)} · ${card.arrival.location}` : card.request.category;
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_200px_160px_auto] items-center gap-4 border-b border-border px-5 py-3 last:border-b-0 max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-y-2">
      {card.eventDate ? <DateTile date={card.eventDate} /> : <span className="size-14" />}
      <div className="min-w-0">
        <Link href={href} className="block truncate text-sm font-semibold text-foreground hover:text-primary">{card.eventName}</Link>
        <p className="truncate text-xs text-muted-foreground">{where}</p>
      </div>
      <div className="min-w-0 max-md:order-4 max-md:col-span-3">
        <p className={cn("truncate text-xs font-semibold", card.yourTurn ? "text-primary" : "text-foreground")}>{card.done ? "Event finished" : card.next.title}</p>
        <div className="mt-1.5"><StepProgress done={card.steps.done} total={card.steps.total} /></div>
      </div>
      <p className="text-xs tabular-nums text-muted-foreground max-md:order-5 max-md:col-span-3">
        {card.money ? `${formatPeso(card.money.released)} of ${formatPeso(card.money.billed)} paid` : "No payment schedule yet"}
      </p>
      <div className="flex justify-end max-md:order-3">
        <BookingRowAction card={card} href={href} onQuick={onQuick} />
      </div>
    </li>
  );
}

function BookingGroupList({ group, onQuick }: { group: BookingGroup; onQuick: (card: BookingCardFacts) => void }) {
  const [open, setOpen] = useState(!group.folded);
  return (
    <section aria-labelledby={`bookings-${group.id}`} className="border-b border-border last:border-b-0">
      <div className="flex items-center gap-2 px-5 pt-4 pb-1">
        <h2 id={`bookings-${group.id}`} className="text-sm font-semibold text-foreground">{group.title}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{group.cards.length}</span>
        {group.folded ? (
          <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-primary">
            {open ? "Hide" : "Show"}<ChevronDown aria-hidden className={cn("size-3.5 transition-transform", open && "rotate-180")} />
          </button>
        ) : null}
      </div>
      {open ? <ul>{group.cards.map((card) => <BookingRow key={card.request.id} card={card} onQuick={onQuick} />)}</ul> : <div className="pb-3" />}
    </section>
  );
}

/**
 * Bookings by stage: a strip of the six stages with their counts, then one list grouped by when each booking needs
 * the supplier. Each row opens the booking's own page; a one-tap step (confirm, acknowledge) runs from the row.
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
  const [stage, setStage] = useState<BookingStage | null>(null);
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
  const stageOf = (card: BookingCardFacts) => bookingStage(card, todayKey);
  const quick = (card: BookingCardFacts) => {
    if (card.quickAction?.kind === "confirm-assignment") handlers.onConfirmAssignment(card.request);
    if (card.quickAction?.kind === "acknowledge-schedule") handlers.onAcknowledgeSchedule(card.request.id, card.quickAction.revision);
  };
  const picked = stage ? cards.filter((card) => stageOf(card) === stage) : cards;
  const groups: BookingGroup[] = stage
    ? [{ id: stage, title: BOOKING_STAGES.find((entry) => entry.id === stage)!.label, cards: groupBookings(picked, todayKey).flatMap((group) => group.cards) }]
    : groupBookings(cards, todayKey);
  return (
    <div className="grid gap-5">
      <StageStrip summaries={stageSummaries(cards, stageOf, todayKey)} active={stage} onPick={setStage} />
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {picked.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground">No bookings at this stage.</p> : groups.map((group) => <BookingGroupList key={`${stage ?? "all"}:${group.id}`} group={group} onQuick={quick} />)}
      </div>
    </div>
  );
}
