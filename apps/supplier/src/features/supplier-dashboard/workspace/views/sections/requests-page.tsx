"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { BadgeCheck, CircleSlash, ClipboardList, FileText } from "lucide-react";
import { formatPortalDate } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import { DateTile, DetailsPanel, FocusPage, OverlayIcon, OverlaySection } from "@prism/ui/overlay";
import { cn } from "@/app/components/ui/utils";
import { formatMoney, initialForm, requestsForQuoting } from "../../model/supplier-workspace-rules";
import { orderRequestCards, requestCardFacts, type DeadlineTone, type RequestCardFacts } from "../../model/request-cards";
import { quoteHistory, type QuoteHistoryRow } from "../../model/quote-history";
import { supplierBookingPageHref, type PrismSupplierQuote, type PrismSupplierQuoteRequest, type PrismSupplierReadinessBoard, type QuoteFormState, type SupplierWorkspace } from "../../model/supplier-workspace-types";
import { useSupplierWorkTarget } from "../../view-models/use-supplier-work-target";
import { QuoteReadOnly, RequestBrief, RequestQuoteCard } from "./request-quote-card";

type View = "to-quote" | "sent" | "decided";
const DECIDED_SHOWN = 8;

const DEADLINE_TEXT: Record<DeadlineTone, string> = { overdue: "text-danger", soon: "text-attention", later: "text-muted-foreground" };

/** How many quotes PMCM picked, what they booked, and how many wait on PMCM now. */
function QuoteStats({ history }: { history: ReturnType<typeof quoteHistory> }) {
  const sent = history.rows.length;
  const rate = sent ? Math.round((history.selected.count / sent) * 100) : 0;
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-3">
      <div><dt className="text-xs text-muted-foreground">Selected by PMCM</dt><dd className="font-heading text-2xl font-bold tabular-nums text-foreground">{history.selected.count} of {sent} <span className="text-sm font-semibold text-muted-foreground">{rate}%</span></dd></div>
      <div><dt className="text-xs text-muted-foreground">Booked through quotes</dt><dd className="font-heading text-2xl font-bold tabular-nums text-foreground">{formatMoney(history.selected.amount)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">With PMCM now</dt><dd className="font-heading text-2xl font-bold tabular-nums text-foreground">{history.pending}</dd></div>
    </dl>
  );
}

/** One open request: when, what PMCM asked for, the deadline and where the quote stands, and its one button. */
function RequestRow({ card, onOpen }: { card: RequestCardFacts; onOpen: () => void }) {
  const yours = card.stage === "to-quote";
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_170px_auto] items-center gap-4 border-b border-border px-5 py-3 last:border-b-0 max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-y-1">
      {card.eventDate ? <DateTile date={card.eventDate} /> : <span className="size-14" />}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{card.eventName}<span className="font-normal text-muted-foreground"> · {card.request.category}</span></p>
        <p className="line-clamp-1 text-xs text-muted-foreground">{card.request.message || "PMCM sent the brief with the request."}</p>
      </div>
      <div className="text-xs max-md:order-4 max-md:col-span-3">
        <p className={cn("font-semibold", card.deadline ? DEADLINE_TEXT[card.deadline.tone] : "text-muted-foreground")}>{card.asked ? "PMCM asked for a revision" : card.deadline?.label ?? "No deadline"}</p>
        <p className="tabular-nums text-muted-foreground">{card.quote ? `Version ${card.quote.revisionNumber ?? 1} sent · ${formatMoney(card.quote.amount)}` : "Not quoted yet"}</p>
      </div>
      <Button type="button" size="sm" variant={yours ? "default" : "outline"} className="max-md:order-3" onClick={onOpen}>{card.action}</Button>
    </li>
  );
}

/** One decided quote: selected (opens its booking), not selected or closed (opens the quote as sent). */
function DecidedRow({ row, onOpen }: { row: QuoteHistoryRow; onOpen: () => void }) {
  const selected = row.outcome === "selected";
  return (
    <li className="flex items-center gap-3 border-b border-border px-5 py-3 last:border-b-0">
      <OverlayIcon icon={selected ? BadgeCheck : CircleSlash} tone={selected ? "success" : "neutral"} className="size-9 rounded-lg [&>svg]:size-4" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{row.eventName}</p>
        <p className="truncate text-xs text-muted-foreground">{selected ? "Selected" : row.outcome === "not-selected" ? "Not selected" : "Closed"} · {formatPortalDate(row.quote.revisedAt ?? row.quote.createdAt)} · {formatMoney(row.quote.amount)}</p>
      </div>
      {selected && row.quote.requestId
        ? <Link href={supplierBookingPageHref(row.quote.requestId)} className="shrink-0 text-sm font-semibold text-primary hover:underline">Open booking</Link>
        : <button type="button" onClick={onOpen} className="shrink-0 text-sm font-semibold text-primary hover:underline">View quote</button>}
    </li>
  );
}

/** The facts above the quote form: where the request stands and its dates. */
function RequestFacts({ card }: { card: RequestCardFacts }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-muted-foreground">{card.status.owner}</p>
      <p className="mt-0.5 text-base font-semibold text-foreground">{card.status.title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{[card.eventDate ? `Event ${formatPortalDate(card.eventDate)}` : "Event date to be confirmed", card.request.dueDate ? `Quote due ${formatPortalDate(card.request.dueDate)}` : null].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

function NoRequests() {
  return (
    <Empty className="rounded-2xl border border-border bg-card p-8">
      <EmptyHeader>
        <EmptyMedia variant="icon"><ClipboardList /></EmptyMedia>
        <EmptyTitle>No quote requests yet.</EmptyTitle>
        <EmptyDescription>PMCM will send scoped quote requests when events are ready.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

type Groups = ReturnType<typeof orderRequestCards>;

/** Open on the first list with something in it. */
function initialView(groups: Groups): View {
  if (groups["to-quote"].length) return "to-quote";
  return groups.sent.length ? "sent" : "decided";
}

function RequestTabs({ tabs, view, onPick }: { tabs: Array<{ id: View; label: string; count: number }>; view: View; onPick: (view: View) => void }) {
  return (
    <div role="tablist" aria-label="Requests and quotes" className="inline-flex w-fit gap-1 rounded-lg bg-muted p-1">
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={view === tab.id} onClick={() => onPick(tab.id)}
          className={cn("rounded-md px-3 py-1.5 text-sm font-medium", view === tab.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {tab.label} <span className="tabular-nums text-muted-foreground">{tab.count}</span>
        </button>
      ))}
    </div>
  );
}

/** Requests to quote, or quotes with PMCM, each opening its brief and form. */
function OpenRequestList({ rows, view, onOpen }: { rows: RequestCardFacts[]; view: View; onOpen: (requestId: string) => void }) {
  if (!rows.length) return <p className="px-5 py-6 text-sm text-muted-foreground">{view === "to-quote" ? "Nothing to quote right now. New requests from PMCM appear here." : "No quotes waiting on PMCM."}</p>;
  return <ul>{rows.map((card) => <RequestRow key={card.request.id} card={card} onOpen={() => onOpen(card.request.id)} />)}</ul>;
}

/** Quotes PMCM decided on, the first few shown and the rest a tap away. */
function DecidedList({ decided, onOpen }: { decided: QuoteHistoryRow[]; onOpen: (quoteId: string) => void }) {
  const [all, setAll] = useState(false);
  if (!decided.length) return <p className="px-5 py-6 text-sm text-muted-foreground">PMCM hasn&apos;t decided on any of your quotes yet.</p>;
  return (
    <>
      <ul>{(all ? decided : decided.slice(0, DECIDED_SHOWN)).map((row) => <DecidedRow key={row.quote.id} row={row} onOpen={() => onOpen(row.quote.id)} />)}</ul>
      {decided.length > DECIDED_SHOWN ? (
        <button type="button" className="w-full border-t border-border px-5 py-3 text-left text-sm font-semibold text-primary hover:bg-muted/50" onClick={() => setAll((value) => !value)}>
          {all ? "Show fewer" : `Show ${decided.length - DECIDED_SHOWN} more`}
        </button>
      ) : null}
    </>
  );
}

type QuoteFormProps = {
  forms: Record<string, QuoteFormState>;
  busy: string | null;
  onUpdateForm: (id: string, patch: Partial<QuoteFormState>) => void;
  onSubmitQuote: (ev: FormEvent<HTMLFormElement>, req: PrismSupplierQuoteRequest) => void;
};

/** One request opened: what PMCM asked for beside the quote form. */
function QuoteFormPage({ open, onClose, forms, busy, onUpdateForm, onSubmitQuote }: QuoteFormProps & { open: RequestCardFacts | undefined; onClose: () => void }) {
  return (
    <FocusPage icon={ClipboardList}
      open={Boolean(open)}
      onClose={onClose}
      title={open ? `${open.request.category} quote` : "Quote"}
      context={open?.eventName}
      editLabel="Your quote"
      previewLabel="The request"
      preview={open ? <RequestBrief req={open.request} quote={open.quote} /> : undefined}
    >
      {open ? (
        <>
          <RequestFacts card={open} />
          <RequestQuoteCard
            req={open.request}
            quote={open.quote}
            form={forms[open.request.id] ?? initialForm(open.quote)}
            busy={busy}
            deadline={open.deadline?.label}
            onUpdateForm={onUpdateForm}
            onSubmitQuote={onSubmitQuote}
          />
        </>
      ) : null}
    </FocusPage>
  );
}

/** A decided quote as sent, with what PMCM asked for when the request had a note. */
function DecidedQuotePanel({ row, onClose }: { row: QuoteHistoryRow | null; onClose: () => void }) {
  const asked = row?.request?.message;
  return (
    <DetailsPanel icon={FileText}
      open={row !== null}
      onOpenChange={(next) => { if (!next) onClose(); }}
      title={row?.eventName ?? "Quote"}
      description={row ? `${row.quote.category} · sent ${formatPortalDate(row.quote.createdAt)}` : undefined}
    >
      {row ? (
        <>
          {asked ? <OverlaySection title="What PMCM asked for"><p className="whitespace-pre-wrap text-sm text-foreground">{asked}</p></OverlaySection> : null}
          <OverlaySection title={asked ? "Your quote" : undefined}><QuoteReadOnly quote={row.quote} /></OverlaySection>
        </>
      ) : null}
    </DetailsPanel>
  );
}

/**
 * Requests & quotes in one place: how many quotes PMCM picked, then one list filtered to what needs a quote, what is
 * with PMCM, or what PMCM decided. An open request opens its brief and the quote form; a selected quote opens its booking.
 */
export function RequestsPage({
  workspace, quoteByRequest, readinessBoard, ...formProps
}: QuoteFormProps & {
  workspace: SupplierWorkspace;
  quoteByRequest: Map<string, PrismSupplierQuote>;
  readinessBoard: PrismSupplierReadinessBoard | null;
}) {
  const requests = requestsForQuoting(workspace.quoteRequests, quoteByRequest);
  const target = useSupplierWorkTarget(requests.map((request) => request.id));
  const cards = requests.map((request) => requestCardFacts(request, quoteByRequest.get(request.id), readinessBoard?.items.find((item) => item.requestId === request.id)));
  const groups = orderRequestCards(cards);
  const history = quoteHistory(workspace.supplierQuotes, workspace.quoteRequests, readinessBoard?.items ?? []);
  const decided = history.rows.filter((row) => row.outcome !== "pending");
  const [view, setView] = useState<View>(() => initialView(groups));
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);

  if (!workspace.quoteRequests.length) return <NoRequests />;
  const tabs: Array<{ id: View; label: string; count: number }> = [
    { id: "to-quote", label: "To quote", count: groups["to-quote"].length },
    { id: "sent", label: "With PMCM", count: groups.sent.length },
    { id: "decided", label: "Decided", count: decided.length },
  ];
  return (
    <div className="grid gap-5">
      {history.rows.length ? <QuoteStats history={history} /> : null}
      <RequestTabs tabs={tabs} view={view} onPick={setView} />
      <div role="tabpanel" className="overflow-hidden rounded-2xl border border-border bg-card">
        {view === "decided" ? <DecidedList decided={decided} onOpen={setOpenQuoteId} /> : <OpenRequestList rows={groups[view]} view={view} onOpen={target.open} />}
      </div>
      <QuoteFormPage open={cards.find((card) => card.request.id === target.openId)} onClose={() => target.open(null)} {...formProps} />
      <DecidedQuotePanel row={history.rows.find((row) => row.quote.id === openQuoteId) ?? null} onClose={() => setOpenQuoteId(null)} />
    </div>
  );
}
