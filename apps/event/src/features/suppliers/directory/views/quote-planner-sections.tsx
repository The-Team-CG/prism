import { useRef } from "react";
import { CalendarDays, Check, ChevronDown, Flag, Send, Upload } from "lucide-react";

import { QUOTE_REQUEST_FILE_LIMIT, supplierStandingLabel, type PrismSupplier, type PrismSupplierCategory } from "@prism/types";
import { useQuoteRequestFiles } from "@/features/files/library";
import { DatePicker } from "@prism/ui/components/date-picker";
import { Button } from "@prism/ui/components/button";
import { Avatar, FocusPage } from "@prism/ui/overlay";
import { formatPortalDate } from "@prism/ui/format-date";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { cx, label, money, RatingStars } from "@/features/pmcm-kit";
import type { SupplierQuoteRequestRow, SupplierQuoteRow } from "@/features/pmcm-kit";
import type { AskQuoteRevisionInput } from "@prism/types";
import { AskRevisionButton, QuoteRevisionLine, QuoteVersionHistory } from "./quote-revision-controls";
import {
  inclusionCountLabel,
  isQuoteClosed,
  quoteRowAccentClass,
  quoteSelectButtonClass,
  quoteSelectLabel,
  submittedBidCopy,
} from "../model/suppliers-directory-rules";

export function QuotePlannerToolbar({
  rangeCopy,
  categoryId,
  categories,
  busy,
  canRequest,
  onCategory,
  onRequest,
}: {
  rangeCopy: { summary: string; badge: string };
  categoryId: string;
  categories: PrismSupplierCategory[];
  busy: boolean;
  canRequest: boolean;
  onCategory: (id: string) => void;
  onRequest: () => void;
}) {
  return (
    <div id="quote-planner" className="scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Quotes for {categories.find((category) => category.id === categoryId)?.name ?? "this service"}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{rangeCopy.summary}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={categoryId} onValueChange={onCategory}>
            <SelectTrigger aria-label="Supplier category" className="h-10 w-56 min-w-0 max-w-full text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" disabled={busy || !canRequest} onClick={onRequest} className="h-10 gap-2 rounded-md px-3 text-sm font-semibold">
            <Send className="size-4" /> Request quotes
          </Button>
        </div>
      </div>
    </div>
  );
}

export function QuoteComparisonSection({
  eventId,
  categoryName,
  rangeCopy,
  quotes,
  requests,
  expandedQuoteId,
  busy,
  onToggleExpanded,
  onSelectQuote,
  onAskRevision,
}: {
  eventId: string;
  categoryName: string;
  rangeCopy: { summary: string; badge: string };
  quotes: SupplierQuoteRow[];
  /** The requests the bids answer, for PMCM's open ask on each. */
  requests: SupplierQuoteRequestRow[];
  expandedQuoteId: string | null;
  busy: boolean;
  onToggleExpanded: (id: string) => void;
  onSelectQuote: (id: string) => void;
  onAskRevision: (quoteId: string, input: AskQuoteRevisionInput) => Promise<boolean>;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Quote comparison</p>
          <h3 className="mt-1 text-lg font-semibold text-foreground">{categoryName}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{submittedBidCopy(quotes.length)}</p>
        </div>
        <span className="text-xs font-medium text-muted-foreground">{rangeCopy.badge}</span>
      </div>
      {quotes.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-border bg-background p-5">
          <p className="font-semibold text-foreground">No submitted quotes yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Send quote requests to available suppliers, then compare returned bids here.
          </p>
        </div>
      ) : (
        // The bids side by side, so price, inclusions and terms compare across at a glance.
        <div className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {quotes.map((quote) => (
            <QuoteComparisonRow
              key={quote.id}
              eventId={eventId}
              quote={quote}
              request={requests.find((request) => request.id === quote.requestId)}
              expanded={expandedQuoteId === quote.id}
              busy={busy}
              onToggle={() => onToggleExpanded(quote.id)}
              onSelect={() => onSelectQuote(quote.id)}
              onAskRevision={onAskRevision}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function QuoteComparisonRow({
  eventId,
  quote,
  request,
  expanded,
  busy,
  onToggle,
  onSelect,
  onAskRevision,
}: {
  eventId: string;
  quote: SupplierQuoteRow;
  request?: SupplierQuoteRequestRow;
  expanded: boolean;
  busy: boolean;
  onToggle: () => void;
  onSelect: () => void;
  onAskRevision: (quoteId: string, input: AskQuoteRevisionInput) => Promise<boolean>;
}) {
  const closed = isQuoteClosed(quote.status);
  return (
    <article aria-label={quote.supplierName} className={cx("flex min-w-0 flex-col rounded-xl border bg-background p-4", quoteRowAccentClass(quote))}>
      <div className="flex items-center gap-3">
        <Avatar name={quote.supplierName} />
        <div className="min-w-0">
          <h4 className="truncate text-sm font-semibold text-foreground">{quote.supplierName}</h4>
          <p className="text-xs font-medium text-muted-foreground">{label(quote.status)}</p>
        </div>
      </div>
      <p className="mt-3 font-heading text-2xl font-bold tabular-nums text-foreground">{money.format(quote.amount)}</p>
      {quote.outsideAcceptableRange ? <p className="flex items-center gap-1 text-xs font-semibold text-danger"><Flag className="size-3.5 fill-danger" />Outside budget range</p> : null}
      <QuoteRevisionLine quote={quote} request={request} />
      <div className="mt-3 grid gap-3 text-sm">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Inclusions</p>
          <button
            onClick={onToggle}
            className="mt-1 inline-flex items-center gap-1 rounded-md border border-border bg-white px-2 py-1 text-xs font-semibold"
          >
            {inclusionCountLabel(quote.inclusions.length)}
            <ChevronDown className={cx("size-3.5 transition", expanded && "rotate-180")} />
          </button>
          {expanded && (
            <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
              {quote.inclusions.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Payment terms</p>
          <p className="mt-1 text-sm text-foreground">{quote.paymentTerms || "Not provided"}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Notes</p>
          <p className="mt-1 line-clamp-3 text-sm text-foreground">{quote.notes || "No notes"}</p>
        </div>
      </div>
      <QuoteVersionHistory eventId={eventId} quoteId={quote.id} versionCount={quote.revisionNumber ?? 1} />
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button
          type="button"
          disabled={busy || closed}
          onClick={onSelect}
          className={cx("mt-3 h-9 flex-1 gap-2 text-sm font-semibold", quoteSelectButtonClass(quote.status))}
        >
          <Check className="size-4" />
          {quoteSelectLabel(quote.status)}
        </Button>
        <AskRevisionButton quote={quote} request={request} busy={busy} onAsk={onAskRevision} />
      </div>
    </article>
  );
}

export function SupplierTierColumns({
  tierOne,
  tierTwo,
  pending,
}: {
  tierOne: PrismSupplier[];
  tierTwo: PrismSupplier[];
  pending: PrismSupplier[];
}) {
  // Only the tiers that hold someone are shown; with nobody in the category, one line says so.
  if (tierOne.length + tierTwo.length + pending.length === 0) {
    return <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">No suppliers in this category yet. Add one from the Suppliers directory.</p>;
  }
  return (
    <div className="grid gap-4 xl:grid-flow-col xl:auto-cols-fr">
      {tierOne.length ? <section className="rounded-lg border border-border bg-card p-4">
        <p className="text-xs font-medium text-success">Auto-suggested Preferred supplier</p>
        <div className="mt-3 space-y-2">
          {tierOne.map((supplier) => (
            <div key={supplier.id} className="border-t border-border pt-3 w-full min-w-0 break-words border-success/25 bg-success-soft text-left text-sm">
              <span className="block break-words font-semibold">{supplier.name}</span>
              <span className="mt-1 flex items-center gap-2 text-xs text-success"><RatingStars rating={supplier.aggregateRating} /></span>
            </div>
          ))}
        </div>
      </section> : null}
      {tierTwo.length ? <section className="rounded-lg border border-border bg-card p-4">
        <p className="text-xs font-medium text-brand-blue">Backup suppliers</p>
        <div className="mt-3 space-y-2">
          {tierTwo.map((supplier) => (
            <div key={supplier.id} className="border-t border-border pt-3 w-full min-w-0 break-words text-left text-sm">
              <span className="block break-words font-semibold">{supplier.name}</span>
              <span className="mt-1 text-xs text-muted-foreground">{supplier.bniMember ? "BNI member · auto-trust" : "Manual backup"}</span>
            </div>
          ))}
        </div>
      </section> : null}
      {pending.length ? <section className="rounded-lg border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">First event, manual select</p>
        <div className="mt-3 space-y-2">
          {pending.map((supplier) => (
            <div key={supplier.id} className="border-t border-border pt-3 w-full min-w-0 break-words text-left text-sm">
              <span className="block break-words font-semibold">{supplier.name}</span>
              <span className="mt-1 text-xs text-muted-foreground">Excluded from auto-suggestions</span>
            </div>
          ))}
        </div>
      </section> : null}
    </div>
  );
}

/**
 * UAT PRO-4: files every supplier in the round downloads from their quote link: the event's own files, or one uploaded
 * here for suppliers only. A plain section of the dialog, not a box.
 */
function QuoteRequestFiles({ eventId, fileIds, onFileIds, confidentialBid }: {
  eventId: string;
  fileIds: string[];
  onFileIds: (ids: string[]) => void;
  confidentialBid: boolean;
}) {
  const files = useQuoteRequestFiles(eventId);
  const input = useRef<HTMLInputElement>(null);
  const full = fileIds.length >= QUOTE_REQUEST_FILE_LIMIT;
  const toggle = (id: string, on: boolean) => onFileIds(on ? [...fileIds, id] : fileIds.filter((value) => value !== id));

  async function upload(file?: File) {
    if (!file) return;
    const id = await files.upload(file);
    if (input.current) input.current.value = "";
    if (id) onFileIds([...fileIds, id]);
  }

  return (
    <section aria-labelledby="quote-request-files-heading" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="quote-request-files-heading" className="text-sm font-semibold text-foreground">
          Files for the suppliers{fileIds.length ? <span className="font-normal text-muted-foreground"> · {fileIds.length} attached</span> : null}
        </h3>
        <Button type="button" variant="outline" size="sm" disabled={files.uploading || full} onClick={() => input.current?.click()}>
          <Upload className="size-4" /> {files.uploading ? "Uploading…" : "Upload a file"}
        </Button>
        <input ref={input} type="file" hidden aria-label="Upload a file for the suppliers" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png,.webp" onChange={(event) => void upload(event.target.files?.[0])} />
      </div>
      <p className="text-xs text-muted-foreground">
        Each supplier downloads these from their quote link. A file you upload here goes to suppliers only; the client doesn&apos;t see it.
        {confidentialBid ? " This is a confidential bid, so check the files don't name the client." : ""}
      </p>
      {files.files.length ? (
        <ul className="max-h-48 divide-y divide-border overflow-y-auto border-y border-border">
          {files.files.map((file) => {
            const checked = fileIds.includes(file.id);
            return (
              <li key={file.id}>
                <label className="flex items-center gap-3 py-2 text-sm">
                  <input type="checkbox" className="size-4" checked={checked} disabled={!checked && full} onChange={(event) => toggle(file.id, event.target.checked)} />
                  <span className="min-w-0 flex-1 truncate text-foreground">{file.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{file.audience}</span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">This event has no files yet.</p>
      )}
      {full ? <p className="text-xs text-muted-foreground">That&apos;s the most one request can carry ({QUOTE_REQUEST_FILE_LIMIT} files).</p> : null}
      {files.error ? <p role="alert" className="text-sm text-destructive">{files.error}</p> : null}
    </section>
  );
}

export function QuoteRequestModal({
  eventId,
  fileIds,
  onFileIds,
  note,
  onNote,
  categoryName,
  groups,
  selectedSupplierIds,
  activeRequestSupplierIds,
  deadline,
  confidentialBid,
  busy,
  canSubmit,
  onToggle,
  onDeadline,
  onConfidential,
  onClose,
  onSubmit,
  tier2Selected,
  tierOverrideReason,
  onTierOverrideReason,
}: {
  eventId: string;
  fileIds: string[];
  onFileIds: (ids: string[]) => void;
  note: string;
  onNote: (value: string) => void;
  tier2Selected: boolean;
  tierOverrideReason: string;
  onTierOverrideReason: (value: string) => void;
  categoryName?: string;
  groups: Array<{ title: string; suppliers: PrismSupplier[] }>;
  selectedSupplierIds: string[];
  activeRequestSupplierIds: Set<string>;
  deadline: string;
  confidentialBid: boolean;
  busy: boolean;
  canSubmit: boolean;
  onToggle: (id: string) => void;
  onDeadline: (value: string) => void;
  onConfidential: (value: boolean) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <FocusPage icon={Send}
      open
      onClose={onClose}
      title="Request quotes"
      context={categoryName}
      primaryAction={<Button type="button" disabled={busy || !canSubmit} onClick={onSubmit}><Send className="size-4" /> Send requests</Button>}
      preview={
        <article className="space-y-3 rounded-xl bg-card p-5 text-sm shadow-sm ring-1 ring-border">
          <h3 className="font-heading text-base font-semibold text-foreground">{categoryName ?? "Quote"} request</h3>
          <p className="text-muted-foreground">{confidentialBid ? "Confidential event: the client and event name are shared only with the supplier PMCM selects." : "The event and client are named in the request."}</p>
          <p className="text-foreground">{deadline ? `Quote due ${formatPortalDate(deadline)}` : "No quote deadline"}</p>
          {note.trim() ? <p className="whitespace-pre-wrap border-t border-border pt-3 text-foreground">{note.trim()}</p> : null}
          <p className="border-t border-border pt-3 text-muted-foreground">
            {selectedSupplierIds.length ? `Goes to ${selectedSupplierIds.length} ${selectedSupplierIds.length === 1 ? "supplier" : "suppliers"}` : "Pick at least one supplier"}{fileIds.length ? ` · ${fileIds.length} ${fileIds.length === 1 ? "file" : "files"} attached` : ""}
          </p>
        </article>
      }
      previewLabel="What suppliers receive"
    >
      <div className="space-y-2">
        {groups.map((group) => (
          <QuoteRequestGroup
            key={group.title}
            title={group.title}
            suppliers={group.suppliers}
            selectedSupplierIds={selectedSupplierIds}
            activeRequestSupplierIds={activeRequestSupplierIds}
            onToggle={onToggle}
          />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="border-t border-border pt-3 text-sm">
          <span className="flex items-center gap-2 font-semibold"><CalendarDays className="size-4" /> Deadline</span>
          <DatePicker aria-label="Quote deadline" value={deadline} onValueChange={onDeadline} className="mt-2 h-10 w-full rounded-lg border border-border bg-white px-3" />
        </div>
        <label className="border-t border-border pt-3 flex items-center justify-between gap-3 text-sm">
          <span>
            <span className="block font-semibold">Confidential Bid</span>
            <span className="text-xs text-muted-foreground">Hide client details from request</span>
          </span>
          <input type="checkbox" checked={confidentialBid} onChange={(event) => onConfidential(event.target.checked)} className="size-5" />
        </label>
      </div>
      {tier2Selected ? (
        <label className="border-t border-border pt-3 block text-sm">
          <span className="block font-semibold">Reason for asking a BNI / Non-BNI Preferred supplier</span>
          <span className="text-xs text-muted-foreground">Needed when a free Preferred supplier is rated for this event&apos;s size. Recorded in the audit trail.</span>
          <input value={tierOverrideReason} maxLength={500} onChange={(event) => onTierOverrideReason(event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-border bg-white px-3 max-sm:text-base" />
        </label>
      ) : null}
      <label className="block border-t border-border pt-3 text-sm">
        <span className="block font-semibold">Note for the suppliers</span>
        <span className="text-xs text-muted-foreground">Optional. What to include, quantities, timing. Every supplier in this request reads it.</span>
        <textarea value={note} maxLength={2000} rows={3} onChange={(event) => onNote(event.target.value)} className="mt-2 w-full rounded-lg border border-border bg-white px-3 py-2 max-sm:text-base" placeholder="For example: two stage options, setup by 2 PM." />
      </label>
      <QuoteRequestFiles eventId={eventId} fileIds={fileIds} onFileIds={onFileIds} confidentialBid={confidentialBid} />
    </FocusPage>
  );
}

function QuoteRequestGroup({
  title,
  suppliers,
  selectedSupplierIds,
  activeRequestSupplierIds,
  onToggle,
}: {
  title: string;
  suppliers: PrismSupplier[];
  selectedSupplierIds: string[];
  activeRequestSupplierIds: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">{title}</p>
      {suppliers.map((supplier) => (
        <QuoteRequestSupplierRow
          key={supplier.id}
          supplier={supplier}
          alreadyRequested={activeRequestSupplierIds.has(supplier.id)}
          checked={selectedSupplierIds.includes(supplier.id)}
          onToggle={onToggle}
        />
      ))}
      {suppliers.length === 0 ? <p className="text-sm text-muted-foreground">No suppliers in this group.</p> : null}
    </div>
  );
}

function QuoteRequestSupplierRow({
  supplier,
  alreadyRequested,
  checked,
  onToggle,
}: {
  supplier: PrismSupplier;
  alreadyRequested: boolean;
  checked: boolean;
  onToggle: (id: string) => void;
}) {
  const hint = alreadyRequested
    ? "Active request already sent"
    : `${supplierStandingLabel(supplier.tier, supplier.bniMember)} - ${supplier.email || supplier.phone || "No contact saved"}`;
  return (
    <label className={cx("flex items-start gap-3 rounded-md border border-border bg-background p-3", alreadyRequested && "opacity-60")}>
      <input
        type="checkbox"
        checked={checked}
        disabled={alreadyRequested}
        onChange={() => onToggle(supplier.id)}
        className="mt-1 size-4"
      />
      <span className="min-w-0">
        <span className="block break-words font-semibold">{supplier.name}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}
