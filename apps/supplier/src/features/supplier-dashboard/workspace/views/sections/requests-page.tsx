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

/**
 * Requests & quotes in one place: how many quotes PMCM picked, then one list filtered to what needs a quote, what is
 * with PMCM, or what PMCM decided. An open request opens its brief and the quote form; a selected quote opens its booking.
 */
export function RequestsPage({
  workspace, quoteByRequest, readinessBoard, forms, busy,
  onUpdateForm, onSubmitQuote,
}: {
  workspace: SupplierWorkspace;
  quoteByRequest: Map<string, PrismSupplierQuote>;
  readinessBoard: PrismSupplierReadinessBoard | null;
  forms: Record<string, QuoteFormState>;
  busy: string | null;
  onUpdateForm: (id: string, patch: Partial<QuoteFormState>) => void;
  onSubmitQuote: (ev: FormEvent<HTMLFormElement>, req: PrismSupplierQuoteRequest) => void;
}) {
  const requests = requestsForQuoting(workspace.quoteRequests, quoteByRequest);
  const target = useSupplierWorkTarget(requests.map((request) => request.id));
  const cards = requests.map((request) => requestCardFacts(request, quoteByRequest.get(request.id), readinessBoard?.items.find((item) => item.requestId === request.id)));
  const groups = orderRequestCards(cards);
  const history = quoteHistory(workspace.supplierQuotes, workspace.quoteRequests, readinessBoard?.items ?? []);
  const decided = history.rows.filter((row) => row.outcome !== "pending");
  const [view, setView] = useState<View>(groups["to-quote"].length ? "to-quote" : groups.sent.length ? "sent" : "decided");
  const [allDecided, setAllDecided] = useState(false);
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);

  if (!workspace.quoteRequests.length) {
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
  const open = cards.find((card) => card.request.id === target.openId);
  const openRow = history.rows.find((row) => row.quote.id === openQuoteId) ?? null;
  const tabs: Array<{ id: View; label: string; count: number }> = [
    { id: "to-quote", label: "To quote", count: groups["to-quote"].length },
    { id: "sent", label: "With PMCM", count: groups.sent.length },
    { id: "decided", label: "Decided", count: decided.length },
  ];
  const rows = view === "decided" ? null : groups[view];
  return (
    <div className="grid gap-5">
      {history.rows.length ? <QuoteStats history={history} /> : null}
      <div role="tablist" aria-label="Requests and quotes" className="inline-flex w-fit gap-1 rounded-lg bg-muted p-1">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={view === tab.id} onClick={() => setView(tab.id)}
            className={cn("rounded-md px-3 py-1.5 text-sm font-medium", view === tab.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            {tab.label} <span className="tabular-nums text-muted-foreground">{tab.count}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="overflow-hidden rounded-2xl border border-border bg-card">
        {rows ? (
          rows.length ? <ul>{rows.map((card) => <RequestRow key={card.request.id} card={card} onOpen={() => target.open(card.request.id)} />)}</ul>
            : <p className="px-5 py-6 text-sm text-muted-foreground">{view === "to-quote" ? "Nothing to quote right now. New requests from PMCM appear here." : "No quotes waiting on PMCM."}</p>
        ) : (
          <>
            {decided.length ? <ul>{(allDecided ? decided : decided.slice(0, DECIDED_SHOWN)).map((row) => <DecidedRow key={row.quote.id} row={row} onOpen={() => setOpenQuoteId(row.quote.id)} />)}</ul>
              : <p className="px-5 py-6 text-sm text-muted-foreground">PMCM hasn&apos;t decided on any of your quotes yet.</p>}
            {decided.length > DECIDED_SHOWN ? (
              <button type="button" className="w-full border-t border-border px-5 py-3 text-left text-sm font-semibold text-primary hover:bg-muted/50" onClick={() => setAllDecided((value) => !value)}>
                {allDecided ? "Show fewer" : `Show ${decided.length - DECIDED_SHOWN} more`}
              </button>
            ) : null}
          </>
        )}
      </div>
      <FocusPage icon={ClipboardList}
        open={Boolean(open)}
        onClose={() => target.open(null)}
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
      <DetailsPanel icon={FileText}
        open={openRow !== null}
        onOpenChange={(next) => { if (!next) setOpenQuoteId(null); }}
        title={openRow?.eventName ?? "Quote"}
        description={openRow ? `${openRow.quote.category} · sent ${formatPortalDate(openRow.quote.createdAt)}` : undefined}
      >
        {openRow ? (
          <>
            {openRow.request?.message ? <OverlaySection title="What PMCM asked for"><p className="whitespace-pre-wrap text-sm text-foreground">{openRow.request.message}</p></OverlaySection> : null}
            <OverlaySection title={openRow.request?.message ? "Your quote" : undefined}><QuoteReadOnly quote={openRow.quote} /></OverlaySection>
          </>
        ) : null}
      </DetailsPanel>
    </div>
  );
}
