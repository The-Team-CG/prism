"use client";

import { useState } from "react";
import { MessageSquareReply, RefreshCw } from "lucide-react";
import type { AskQuoteRevisionInput } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { DatePicker } from "@prism/ui/components/date-picker";
import { FormDialog } from "@prism/ui/overlay";
import { formatPortalDate, formatPortalDateTime } from "@prism/ui/format-date";
import { money, type SupplierQuoteRequestRow, type SupplierQuoteRow } from "@/features/pmcm-kit";
import { defaultRevisionDueDate, quoteRevisionState } from "../model/suppliers-directory-rules";
import { useQuoteVersions } from "../view-models/use-quote-versions";

/** The bid's version and, when PMCM asked for a revision, what it asked and by when. */
export function QuoteRevisionLine({ quote, request }: { quote: SupplierQuoteRow; request?: SupplierQuoteRequestRow }) {
  const { asked } = quoteRevisionState(quote, request);
  const version = quote.revisionNumber ?? 1;
  return (
    <div className="mt-1 grid gap-0.5 text-xs text-muted-foreground">
      {version > 1 ? <p>Version {version}{quote.previousAmount != null ? ` · was ${money.format(quote.previousAmount)}` : ""}</p> : null}
      {asked ? <p className="text-foreground">Revision asked · due {formatPortalDateTime(asked.dueAt, "")}: {asked.note}</p> : null}
    </div>
  );
}

/** Every version of the bid, newest first, loaded when PMCM opens it. */
export function QuoteVersionHistory({ eventId, quoteId, versionCount }: { eventId: string; quoteId: string; versionCount: number }) {
  const [open, setOpen] = useState(false);
  const { versions, loading } = useQuoteVersions(eventId, quoteId, open);
  if (versionCount < 2) return null;
  return (
    <details className="mt-3 text-sm" onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer text-xs font-semibold text-foreground">All {versionCount} versions</summary>
      {loading ? <p className="mt-2 text-xs text-muted-foreground">Loading versions…</p> : (
        <ol className="mt-2 divide-y divide-border border-y border-border">
          {[...versions].reverse().map((version) => (
            <li key={version.versionNumber} className="grid gap-0.5 py-2">
              <p className="flex flex-wrap justify-between gap-2">
                <span className="font-medium text-foreground">Version {version.versionNumber}</span>
                <span className="tabular-nums text-foreground">{money.format(version.amount)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {formatPortalDate(version.createdAt)}{version.askedNote ? ` · answered PMCM's ask: "${version.askedNote}"` : ""}
                {version.paymentTerms ? ` · ${version.paymentTerms}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}

/** PMCM's "Ask for a revised quote": what should change and the day it is due. */
export function AskRevisionButton({ quote, request, busy, onAsk }: {
  quote: SupplierQuoteRow;
  request?: SupplierQuoteRequestRow;
  busy: boolean;
  onAsk: (quoteId: string, input: AskQuoteRevisionInput) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [dueDate, setDueDate] = useState(defaultRevisionDueDate);
  if (!quoteRevisionState(quote, request).canAsk) return null;

  async function send() {
    if (await onAsk(quote.id, { note: note.trim(), dueDate })) {
      setOpen(false);
      setNote("");
    }
  }

  return (
    <>
      <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(true)} className="mt-3 h-9 gap-2 text-sm font-semibold">
        <MessageSquareReply className="size-4" /> Ask for a revised quote
      </Button>
      <FormDialog icon={RefreshCw}
        open={open}
        onOpenChange={setOpen}
        title={`Ask ${quote.supplierName} for a revised quote`}
        description="They answer once by the due date; otherwise their current quote stands."
        submitLabel="Send the ask"
        busy={busy}
        canSubmit={Boolean(note.trim() && dueDate)}
        dirty={Boolean(note.trim())}
        onSubmit={(event) => { event.preventDefault(); void send(); }}
      >
        <label className="grid gap-1.5 text-sm">
          <span className="font-semibold text-foreground">What should change</span>
          <textarea value={note} maxLength={1000} rows={4} onChange={(event) => setNote(event.target.value)} className="w-full rounded-lg border border-border bg-white px-3 py-2 max-sm:text-base" placeholder="For example: drop the LED wall and bring the price under ₱400,000." />
        </label>
        <div className="grid gap-1.5 text-sm">
          <span className="font-semibold text-foreground">Due</span>
          <DatePicker aria-label="Revision due date" value={dueDate} onValueChange={setDueDate} className="h-10 w-full rounded-lg border border-border bg-white px-3" />
        </div>
      </FormDialog>
    </>
  );
}
