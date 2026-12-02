"use client";

import { FormEvent } from "react";
import { LockKeyhole, Send } from "lucide-react";
import type { PrismSupplierQuoteForSupplier } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Input } from "@prism/ui/components/input";
import { cn } from "@/app/components/ui/utils";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { closedRequestReason, formatMoney, isQuoteLocked, quoteWindow, statusLabel } from "../../model/supplier-workspace-rules";
import { COMMON_PAYMENT_TERMS } from "../../model/request-cards";
import type { PrismSupplierQuote, PrismSupplierQuoteRequest, QuoteFormState } from "../../model/supplier-workspace-types";
import { QuoteRequestFiles } from "./quote-request-files";
import { QuoteVersionHistory } from "./quote-version-history";

function quoteSubmitLabel(sending: boolean, nextVersion: number | null, asked: boolean) {
  if (sending) return "Sending…";
  if (asked) return "Send revised quote";
  return nextVersion ? `Send version ${nextVersion}` : "Send quote to PMCM";
}

const TEXTAREA = "rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

/** A quote that can no longer change reads as a record, never as a greyed-out form. */
export function QuoteReadOnly({ quote }: { quote: PrismSupplierQuoteForSupplier }) {
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-3">
      <div><dt className="text-muted-foreground">Amount</dt><dd className="mt-0.5 font-semibold tabular-nums text-foreground">{formatMoney(quote.amount)}</dd></div>
      <div><dt className="text-muted-foreground">Version</dt><dd className="mt-0.5 text-foreground">Version {quote.revisionNumber ?? 1}</dd></div>
      <div><dt className="text-muted-foreground">Status</dt><dd className="mt-0.5 text-foreground">{statusLabel(quote.status)}</dd></div>
      <div className="sm:col-span-3"><dt className="text-muted-foreground">Payment terms</dt><dd className="mt-0.5 break-words text-foreground">{quote.paymentTerms || "—"}</dd></div>
      <div className="sm:col-span-3">
        <dt className="text-muted-foreground">Inclusions</dt>
        <dd className="mt-0.5 text-foreground">
          {quote.inclusions.length ? <ul className="list-disc space-y-0.5 pl-5">{quote.inclusions.map((item) => <li key={item} className="break-words">{item}</li>)}</ul> : "—"}
        </dd>
      </div>
      {quote.notes ? <div className="sm:col-span-3"><dt className="text-muted-foreground">Notes</dt><dd className="mt-0.5 break-words text-foreground">{quote.notes}</dd></div> : null}
    </dl>
  );
}

/** UAT 8.5: the deadline rule, said before the supplier sends or updates a quote. */
export const QUOTE_DEADLINE_RULE = "You can update your quote until the deadline. After it, your latest version stands unless PMCM asks you to revise it.";

/** "₱420,000" under the amount box, so a missing or extra zero shows before the quote goes out. */
function amountEcho(amount: string) {
  const value = Number(amount);
  return Number.isFinite(value) && value > 0 ? formatMoney(value) : null;
}

/**
 * What PMCM asked for, read beside the quote: the brief, PMCM's ask for a revision when there is one, the files PMCM
 * attached and every version already sent.
 */
export function RequestBrief({ req, quote }: { req: PrismSupplierQuoteRequest; quote?: PrismSupplierQuote }) {
  const asked = quoteWindow(req, quote) === "asked";
  return (
    <div className="grid gap-5">
      <section aria-labelledby={`brief-${req.id}`} className="grid gap-1.5">
        <h3 id={`brief-${req.id}`} className="text-sm font-semibold text-foreground">What PMCM asked for</h3>
        <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{req.message || `A quote for ${req.category}. PMCM did not add a note.`}</p>
        {req.confidentialBid ? <p className="text-xs text-muted-foreground">Confidential bid: the client and event name are shared if PMCM selects your quote.</p> : null}
      </section>
      {asked ? (
        <section aria-labelledby={`ask-${req.id}`} className="grid gap-1.5 border-l-2 border-primary pl-3">
          <h3 id={`ask-${req.id}`} className="text-sm font-semibold text-foreground">PMCM asked for a revised quote</h3>
          <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{req.revisionNote}</p>
          <p className="text-xs text-muted-foreground">Send it by {formatPortalDateTime(req.revisionDueAt ?? null, "the due date")}. If you don't, your current quote stands.</p>
        </section>
      ) : null}
      <QuoteRequestFiles requestId={req.id} />
      {quote ? <QuoteVersionHistory requestId={req.id} versionCount={quote.revisionNumber ?? 1} /> : null}
    </div>
  );
}

function quoteFormTitle(asked: boolean, quote: PrismSupplierQuote | undefined): string {
  if (asked) return "Your revised quote";
  return quote ? `Version ${(quote.revisionNumber ?? 1) + 1}` : "Your quote";
}

function quoteFormHint(asked: boolean, quote: PrismSupplierQuote | undefined): string {
  if (asked) return "Change what PMCM asked about and send it. It becomes your quote; every earlier version stays on record.";
  if (quote) return `Version ${quote.revisionNumber ?? 1} is with PMCM. Update it until the deadline; PMCM compares your latest version.`;
  return "PMCM reviews your offer against the request. Sending a quote does not confirm a booking.";
}

/** Which version the form sends, what sending it does, and (unless PMCM asked) the deadline rule. */
function QuoteFormIntro({ quote, asked }: { quote: PrismSupplierQuote | undefined; asked: boolean }) {
  return (
    <div>
      <h3 className="text-base font-semibold text-foreground">{quoteFormTitle(asked, quote)}</h3>
      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{quoteFormHint(asked, quote)}</p>
      {asked ? null : <p role="note" className="mt-1 text-xs font-medium leading-5 text-foreground">{QUOTE_DEADLINE_RULE}</p>}
    </div>
  );
}

/**
 * The quote itself: the form, or the sent quote once it can no longer change. Common payment terms fill in with one
 * tap, the amount reads back in pesos, and the button says which version it sends.
 */
export function RequestQuoteCard({
  req,
  quote,
  form,
  busy,
  deadline,
  onUpdateForm,
  onSubmitQuote,
}: {
  req: PrismSupplierQuoteRequest;
  quote?: PrismSupplierQuote;
  form: QuoteFormState;
  busy: string | null;
  /** "Due in 3 days", shown beside the send button. */
  deadline?: string | null;
  onUpdateForm: (id: string, patch: Partial<QuoteFormState>) => void;
  onSubmitQuote: (ev: FormEvent<HTMLFormElement>, req: PrismSupplierQuoteRequest) => void;
}) {
  const locked = isQuoteLocked(req, quote);
  const nextVersion = quote ? (quote.revisionNumber ?? 1) + 1 : null;
  const asked = quoteWindow(req, quote) === "asked";
  const echo = amountEcho(form.amount);

  return (
    <div className="grid gap-5">

      {locked ? (
        <section aria-label="Your quote" className="grid gap-4 border-t border-border pt-5">
          <p className="flex items-start gap-2 text-sm text-muted-foreground"><LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{closedRequestReason(req, quote)}</p>
          {quote ? <QuoteReadOnly quote={quote} /> : null}
        </section>
      ) : (
        <form onSubmit={(ev) => onSubmitQuote(ev, req)} className="grid gap-4">
          <QuoteFormIntro quote={quote} asked={asked} />
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Quote amount
            <span className="relative">
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-lg font-semibold text-muted-foreground">₱</span>
              <Input required value={form.amount} onChange={(e) => onUpdateForm(req.id, { amount: e.target.value })} type="number" min="1" step="1" inputMode="numeric" aria-label="Quote amount in pesos" className="h-12 rounded-md pl-8 text-lg font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
            </span>
            <span aria-live="polite" className="text-xs font-normal tabular-nums text-muted-foreground">{echo ? `PMCM will see ${echo}` : "Whole pesos, VAT included if you charge it."}</span>
          </label>
          <div className="grid gap-1.5">
            <label htmlFor={`terms-${req.id}`} className="text-sm font-medium text-foreground">Payment terms</label>
            <Input id={`terms-${req.id}`} value={form.paymentTerms} onChange={(e) => onUpdateForm(req.id, { paymentTerms: e.target.value })} className="h-11 rounded-md" placeholder="How and when PMCM pays you" />
            <div role="group" aria-label="Common payment terms" className="flex flex-wrap gap-1.5">
              {COMMON_PAYMENT_TERMS.map((terms) => (
                <button
                  key={terms}
                  type="button"
                  aria-pressed={form.paymentTerms === terms}
                  onClick={() => onUpdateForm(req.id, { paymentTerms: terms })}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs transition-colors",
                    form.paymentTerms === terms ? "border-primary bg-primary-soft text-primary" : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  {terms}
                </button>
              ))}
            </div>
          </div>
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Inclusions, one per line
            <textarea value={form.inclusions} onChange={(e) => onUpdateForm(req.id, { inclusions: e.target.value })} rows={4} className={TEXTAREA} placeholder={"Registration kiosks and printers\nOn-site operator\nIngress crew"} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Notes for PMCM
            <textarea value={form.notes} onChange={(e) => onUpdateForm(req.id, { notes: e.target.value })} rows={2} className={TEXTAREA} placeholder="Availability, exclusions, setup assumptions…" />
          </label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="submit" disabled={busy === req.id} className="h-11 rounded-md font-semibold">
              <Send className="size-4" />{quoteSubmitLabel(busy === req.id, nextVersion, asked)}
            </Button>
            {deadline ? <span className="text-sm text-muted-foreground">{deadline}</span> : null}
          </div>
        </form>
      )}
    </div>
  );
}
