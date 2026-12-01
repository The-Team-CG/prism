"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AlertTriangle, ChevronDown, Download, Hourglass, Scale, Truck, WalletCards, type LucideIcon } from "lucide-react";
import { useResource } from "@prism/portal-query";
import type { PrismFinanceDesk, PrismFinanceDeskEvent, PrismFinanceDeskPayout } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Card } from "@prism/ui/components/card";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { PrismEmptyLine, PrismSection } from "@prism/ui/page-blocks";
import { formatPeso, PaymentProgressBar } from "@prism/ui/payment-track";
import { cn } from "@/app/components/ui/utils";
import { financeDesk } from "../data/finance-desk-resource";
import { agingBuckets, cashOutlook } from "../model/finance-desk-analysis";
import { financeHeadline, financeStep, payoutState, type FinanceTone, type PayoutState } from "../model/finance-desk-rules";
import { useFinanceDeskViewModel } from "../view-models/use-finance-desk-view-model";
import { AgingChart, CashOutlookChart } from "./finance-charts";
import { FinanceQueue } from "./finance-queue";

const TONE_TEXT: Record<FinanceTone, string> = { danger: "text-danger", attention: "text-attention", info: "text-info", success: "text-success", neutral: "text-foreground" };

function Tile({ icon: Icon, label, value, detail, tone }: { icon: LucideIcon; label: string; value: string; detail: string; tone: string }) {
  return (
    <Card className="flex-row items-center gap-3 p-4">
      <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-full", tone)}><Icon className="size-5" /></span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold tabular-nums text-foreground">{value}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
    </Card>
  );
}

const quiet = "bg-muted text-muted-foreground";

function Tiles({ totals }: { totals: PrismFinanceDesk["totals"] }) {
  const owedToSuppliers = totals.supplierOverdue + totals.supplierDueSoon;
  const reviews = totals.openDisputes + totals.pendingCorrections;
  // Money received but not yet on a payment is checked the same way as a reported payment, so it shares the tile.
  const toCheck = totals.toVerify + totals.unapplied;
  const toCheckDetail = [totals.toVerifyCount === 1 ? "1 payment" : `${totals.toVerifyCount} payments`, totals.unapplied ? `${formatPeso(totals.unapplied)} not yet applied` : null].filter(Boolean).join(" · ");
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Tile icon={AlertTriangle} label="Clients overdue" value={formatPeso(totals.clientOverdue)} detail={`${formatPeso(totals.clientDueSoon)} more due in two weeks`} tone={totals.clientOverdue ? "bg-danger-soft text-danger" : quiet} />
      <Tile icon={Hourglass} label="To verify" value={formatPeso(toCheck)} detail={toCheckDetail} tone={toCheck ? "bg-info-soft text-info" : quiet} />
      <Tile icon={Truck} label="Owed to suppliers" value={formatPeso(owedToSuppliers)} detail={totals.supplierOverdue ? `${formatPeso(totals.supplierOverdue)} late` : "Due within a week"} tone={totals.supplierOverdue ? "bg-danger-soft text-danger" : owedToSuppliers ? "bg-attention-soft text-attention" : quiet} />
      <Tile icon={Scale} label="Disputes and corrections" value={String(reviews)} detail={`${totals.openDisputes} disputes · ${totals.pendingCorrections} corrections`} tone={reviews ? "bg-attention-soft text-attention" : quiet} />
    </div>
  );
}

// Five columns need the room a desktop gives; a tablet beside the sidebar keeps the stacked rows phones use.
const BALANCE_GRID = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 px-5 py-3 lg:grid-cols-[minmax(0,1.6fr)_7.5rem_minmax(0,1fr)_7.5rem_minmax(0,1.1fr)] lg:items-center";

/** One event's client money as a row: billed, how far paid, what is still owed, and what happens next. */
function BalanceRow({ event, todayKey }: { event: PrismFinanceDeskEvent; todayKey: string }) {
  const headline = financeHeadline(event, todayKey);
  const outstanding = Math.max(0, event.billed - event.paid);
  return (
    <li className={cn("relative transition-colors hover:bg-surface-raised has-[a:focus-visible]:bg-surface-raised", BALANCE_GRID)}>
      <span className="min-w-0">
        <Link href={`/dashboard/events/${event.eventId}/billing`} className="block truncate text-sm font-semibold text-foreground outline-none after:absolute after:inset-0">{event.eventName}</Link>
        <span className="block truncate text-xs text-muted-foreground">{[event.clientName, event.eventDate ? formatPortalDate(event.eventDate) : null, event.statementNumber].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="text-right text-sm tabular-nums text-muted-foreground lg:order-none"><span className="lg:hidden">Billed </span>{formatPeso(event.billed)}</span>
      <PaymentProgressBar steps={event.milestones.map((milestone) => financeStep(milestone, todayKey))} className="col-span-2 lg:col-span-1" />
      <span className="text-sm font-semibold tabular-nums text-foreground lg:text-right"><span className="font-normal text-muted-foreground lg:hidden">Outstanding </span>{formatPeso(outstanding)}</span>
      <span className={cn("text-right text-sm font-medium tabular-nums lg:text-left", TONE_TEXT[headline.tone])}>{headline.title}</span>
    </li>
  );
}

/** Rows shown before "Show all": the most overdue, which is what the page is for. */
const BALANCES_SHOWN = 8;

function ClientBalances({ events, todayKey, onExport }: { events: PrismFinanceDeskEvent[]; todayKey: string; onExport: () => void }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? events : events.slice(0, BALANCES_SHOWN);
  return (
    <PrismSection
      id="finance-events" title="Client balances" count={events.length} description="Each event's client payments, most overdue first." flush
      action={events.length ? <Button type="button" variant="outline" size="sm" onClick={onExport}><Download aria-hidden className="size-4" />Download spreadsheet</Button> : null}
    >
      {events.length === 0 ? (
        <div className="px-5 py-4"><PrismEmptyLine icon={WalletCards}>No billing statements yet. One is issued when a client signs the conforme.</PrismEmptyLine></div>
      ) : (
        <>
          <div aria-hidden className={cn(BALANCE_GRID, "hidden border-b border-border py-2 text-xs text-muted-foreground lg:grid")}>
            <span>Event</span><span className="text-right">Billed</span><span>Paid</span><span className="text-right">Outstanding</span><span>Next</span>
          </div>
          <ul className="divide-y divide-border">{shown.map((event) => <BalanceRow key={event.eventId} event={event} todayKey={todayKey} />)}</ul>
          {events.length > shown.length ? (
            <button type="button" onClick={() => setShowAll(true)} className="flex min-h-11 w-full items-center gap-1 border-t border-border px-5 text-sm font-medium text-primary hover:bg-surface-raised">
              Show all {events.length}<ChevronDown aria-hidden className="size-4" />
            </button>
          ) : null}
        </>
      )}
    </PrismSection>
  );
}

const PAYOUT_LOOK: Record<PayoutState, { label: string; tone: string }> = {
  paid: { label: "Paid out", tone: "bg-success-soft text-success" },
  overdue: { label: "Late", tone: "bg-danger-soft text-danger" },
  "due-soon": { label: "Due soon", tone: "bg-attention-soft text-attention" },
  partly: { label: "Part paid", tone: "bg-primary-soft text-primary" },
  upcoming: { label: "Scheduled", tone: "bg-muted text-muted-foreground" },
};

function PayoutRow({ payout, todayKey }: { payout: PrismFinanceDeskPayout; todayKey: string }) {
  const state = payoutState(payout, todayKey);
  const share = payout.amount > 0 ? Math.min(100, (payout.released / payout.amount) * 100) : 0;
  return (
    <li className="relative grid gap-2 px-5 py-3 hover:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-center sm:gap-4">
      <span className="min-w-0">
        <Link href={`/dashboard/events/${payout.eventId}/suppliers`} className="block truncate text-sm font-semibold text-foreground outline-none after:absolute after:inset-0">{payout.supplierName} · {payout.label}</Link>
        <span className="block truncate text-xs text-muted-foreground">{payout.eventName}{payout.dueDate ? ` · due ${formatPortalDate(payout.dueDate)}` : ""}</span>
      </span>
      <span className="block">
        <span className="block h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-success" style={{ width: `${share}%` }} /></span>
        <span className="mt-1 block text-xs tabular-nums text-muted-foreground">{formatPeso(payout.released)} of {formatPeso(payout.amount)}</span>
      </span>
      <span className={cn("w-fit rounded-md px-2 py-0.5 text-xs font-medium", PAYOUT_LOOK[state].tone)}>{PAYOUT_LOOK[state].label}</span>
    </li>
  );
}

/** Open payouts first, soonest first; paid ones fold away until asked for. */
function Payouts({ payouts, todayKey }: { payouts: PrismFinanceDeskPayout[]; todayKey: string }) {
  const [showPaid, setShowPaid] = useState(false);
  const open = payouts.filter((payout) => payout.released < payout.amount);
  const paid = payouts.filter((payout) => payout.released >= payout.amount);
  return (
    <PrismSection id="finance-payouts" title="Supplier payouts" count={open.length} description="What PMCM owes suppliers, soonest first." flush>
      {payouts.length === 0 ? (
        <div className="px-5 py-4"><PrismEmptyLine icon={Truck}>No supplier payment schedules yet.</PrismEmptyLine></div>
      ) : (
        <>
          <ul className="divide-y divide-border">{open.map((payout) => <PayoutRow key={payout.id} payout={payout} todayKey={todayKey} />)}</ul>
          {paid.length > 0 && !showPaid ? (
            <button type="button" onClick={() => setShowPaid(true)} className="flex min-h-11 w-full items-center gap-1 border-t border-border px-5 text-sm font-medium text-primary hover:bg-surface-raised">
              Show {paid.length} paid<ChevronDown aria-hidden className="size-4" />
            </button>
          ) : null}
          {showPaid ? <ul className="divide-y divide-border border-t border-border">{paid.map((payout) => <PayoutRow key={payout.id} payout={payout} todayKey={todayKey} />)}</ul> : null}
        </>
      )}
    </PrismSection>
  );
}

/** The desk's own tabs; Receipts and Payment details sit beside them as their own pages. */
export type FinanceDeskPart = "todo" | "clients" | "suppliers";
export type FinanceTabCounts = Record<FinanceDeskPart, number>;

function FinanceDesk({ desk, todayKey, part, renderTabs }: { desk: PrismFinanceDesk; todayKey: string; part: FinanceDeskPart; renderTabs: (counts: FinanceTabCounts) => ReactNode }) {
  const vm = useFinanceDeskViewModel(desk, todayKey);
  const { totals, queue, events, payouts } = desk;
  const counts = { todo: queue.length, clients: events.length, suppliers: payouts.filter((payout) => payout.released < payout.amount).length };
  return (
    <div className="space-y-5">
      <Tiles totals={totals} />
      {renderTabs(counts)}
      {part === "todo" ? (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <FinanceQueue total={queue.length} vm={vm} />
          <CashOutlookChart weeks={cashOutlook(events, payouts, todayKey)} />
        </div>
      ) : null}
      {part === "clients" ? (
        <>
          <AgingChart buckets={agingBuckets(events, todayKey)} />
          <ClientBalances events={events} todayKey={todayKey} onExport={vm.exportCsv} />
        </>
      ) : null}
      {part === "suppliers" ? <Payouts payouts={payouts} todayKey={todayKey} /> : null}
    </div>
  );
}

/**
 * Finance across every event, on one screen: the four figures that need attention, then tabs. To do is the work
 * waiting on PMCM with quick jobs done in place beside the next weeks of money in and out; Clients is what each
 * event owes by lateness; Suppliers is what PMCM owes. Long lists live in their own tab instead of one long page.
 */
export function FinanceDeskView({ part, renderTabs }: { part: FinanceDeskPart; renderTabs: (counts: FinanceTabCounts) => ReactNode }) {
  const desk = useResource(financeDesk, "signed-in");
  if (desk.status === "error" && !desk.data) return <p role="alert" className="text-sm text-destructive">{desk.error.message}</p>;
  if (!desk.data) return <p className="text-sm text-muted-foreground">Loading finance…</p>;
  return <FinanceDesk desk={desk.data} todayKey={manilaDateKey()} part={part} renderTabs={renderTabs} />;
}
