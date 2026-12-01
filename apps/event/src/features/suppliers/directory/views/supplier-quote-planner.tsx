import { useEffect, useRef, useState } from "react";
import { Button } from "@prism/ui/components/button";
import { DatePicker } from "@prism/ui/components/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";

import type { AddSupplierQuoteInput, AskQuoteRevisionInput, PrismSupplier, PrismSupplierCategory, PrismSupplierQuoteRoundComparison, SupplierAvailabilityInput } from "@prism/types";
import { AwaitingQuotes } from "./awaiting-quotes";
import { money } from "@/features/pmcm-kit";
import type { SupplierQuoteRequestRow, SupplierQuoteRow, SupplierQuoteSelectHandler, SupplierRequestHandler } from "@/features/pmcm-kit";
import {
  isQuoteRequestReady,
  quoteAcceptableRangeCopy,
  toggleSupplierSelection,
} from "../model/suppliers-directory-rules";
import {
  QuoteComparisonSection,
  QuotePlannerToolbar,
  QuoteRequestModal,
  SupplierTierColumns,
} from "./quote-planner-sections";

/** Radix Select cannot hold an empty-string item, so "none" stands for an unset choice. */
const NONE = "none";

export function SupplierQuotePlanner({
  eventId,
  categories,
  suppliers,
  requests,
  quotes,
  onRequestQuotes,
  onSelectQuote,
  onLogQuote,
  busy,
  onCompareRound,
  onSetAvailability,
  onAskRevision,
  focusCategoryId,
}: {
  eventId: string;
  /** The service chosen above the planner: the planner switches to its category when it changes. */
  focusCategoryId?: string;
  categories: PrismSupplierCategory[];
  suppliers: PrismSupplier[];
  requests: SupplierQuoteRequestRow[];
  quotes: SupplierQuoteRow[];
  onRequestQuotes: SupplierRequestHandler;
  onSelectQuote: SupplierQuoteSelectHandler;
  /** Records a quote a supplier sent outside its link; resolves false when it was not saved. */
  onLogQuote: (input: AddSupplierQuoteInput) => Promise<boolean>;
  onCompareRound: (roundId: string) => Promise<PrismSupplierQuoteRoundComparison>;
  onSetAvailability: (supplierId: string, input: SupplierAvailabilityInput) => Promise<unknown>;
  /** Asks a supplier for a revised quote; resolves false when it was not sent. */
  onAskRevision: (quoteId: string, input: AskQuoteRevisionInput) => Promise<boolean>;
  busy: boolean;
}) {
  const preferredCategoryId = categories.find((category) => category.slug === "digital-registration")?.id ?? categories[0]?.id ?? "";
  const [categoryId, setCategoryId] = useState(preferredCategoryId);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
  const [confidentialBid, setConfidentialBid] = useState(false);
  const [tierOverrideReason, setTierOverrideReason] = useState("");
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [deadline, setDeadline] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    return date.toISOString().slice(0, 10);
  });
  const [expandedQuoteId, setExpandedQuoteId] = useState<string | null>(null);
  const [comparison, setComparison] = useState<PrismSupplierQuoteRoundComparison | null>(null);
  const comparisonRequest = useRef(0);
  const [comparisonBusy, setComparisonBusy] = useState(false);
  const [comparisonError, setComparisonError] = useState<string | null>(null);

  useEffect(() => {
    if (categoryId && categories.some((category) => category.id === categoryId)) return;
    setCategoryId(preferredCategoryId);
  }, [categoryId, categories, preferredCategoryId]);

  useEffect(() => () => { comparisonRequest.current += 1; }, []);

  useEffect(() => {
    if (!focusCategoryId || !categories.some((item) => item.id === focusCategoryId)) return;
    setCategoryId(focusCategoryId);
    comparisonRequest.current += 1;
    setComparison(null);
    setComparisonBusy(false);
  }, [focusCategoryId, categories]);

  const category = categories.find((item) => item.id === categoryId);
  const categorySuppliers = suppliers.filter((supplier) => supplier.categoryId === categoryId);
  const tierOne = categorySuppliers.filter((supplier) => supplier.tier === "tier_1");
  const tierTwo = categorySuppliers.filter((supplier) => supplier.tier === "tier_2");
  const pending = categorySuppliers.filter((supplier) => supplier.tier === "pending_first_event");
  const categoryRequests = requests.filter((request) => request.categoryId === categoryId || request.category === category?.name);
  const categoryQuotes = quotes.filter((quote) => quote.categoryId === categoryId || quote.category === category?.name);
  const roundIds = [...new Set(categoryRequests.flatMap((request) => request.roundId ? [request.roundId] : []))];
  const roundNumbers = new Map(categoryRequests.flatMap((request) => request.roundId ? [[request.roundId, request.roundNumber] as const] : []));
  const comparisonQuotes = comparison?.bids.map((bid) => ({
    ...bid,
    supplierId: bid.supplierId ?? undefined,
    categoryId,
    category: comparison.category,
    inclusions: bid.inclusions ?? [],
    paymentTerms: bid.paymentTerms ?? "",
    notes: bid.notes ?? "",
    createdAt: "",
  })) ?? null;
  const activeRequestSupplierIds = new Set(
    categoryRequests
      .filter((request) => request.supplierId && !["closed", "expired"].includes(request.status))
      .map((request) => request.supplierId as string),
  );
  const availableTierOne = tierOne.filter((supplier) => !activeRequestSupplierIds.has(supplier.id));
  const availableTierTwo = tierTwo.filter((supplier) => !activeRequestSupplierIds.has(supplier.id));
  const availablePending = pending.filter((supplier) => !activeRequestSupplierIds.has(supplier.id));
  const availableRequestSuppliers = [...availableTierOne, ...availableTierTwo, ...availablePending];
  const selectedAvailableSupplierIds = selectedSupplierIds.filter((supplierId) => !activeRequestSupplierIds.has(supplierId));
  const rangeCopy = quoteAcceptableRangeCopy(
    {
      acceptableMin: category?.acceptableMin ?? undefined,
      acceptableMax: category?.acceptableMax ?? undefined,
    },
    (amount) => money.format(amount),
  );
  const requestGroups = [
    { title: "Tier 1", suppliers: tierOne },
    { title: "Backup", suppliers: tierTwo },
    { title: "First event", suppliers: pending },
  ];

  function openRequestModal() {
    setSelectedSupplierIds((availableTierOne.length ? availableTierOne : availableTierTwo).map((supplier) => supplier.id));
    setConfidentialBid(false);
    setTierOverrideReason("");
    setFileIds([]);
    setNote("");
    setModalOpen(true);
  }

  function compareRound(roundId: string) {
    const request = ++comparisonRequest.current;
    setComparisonBusy(true);
    setComparisonError(null);
    void onCompareRound(roundId)
      .then((result) => { if (request === comparisonRequest.current) setComparison(result); })
      .catch((cause: unknown) => { if (request === comparisonRequest.current) setComparisonError(cause instanceof Error ? cause.message : "Unable to load quote comparison."); })
      .finally(() => { if (request === comparisonRequest.current) setComparisonBusy(false); });
  }

  function toggleSupplier(supplierId: string) {
    setSelectedSupplierIds((current) => toggleSupplierSelection(current, supplierId));
  }

  async function submitQuoteRequest() {
    if (!isQuoteRequestReady({ supplierIds: selectedAvailableSupplierIds })) return;
    await onRequestQuotes({
      categoryId,
      supplierIds: selectedAvailableSupplierIds,
      confidentialBid,
      deadline,
      ...(fileIds.length ? { fileObjectIds: fileIds } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(tierOverrideReason.trim() ? { tierOverrideReason: tierOverrideReason.trim() } : {}),
    });
    setModalOpen(false);
  }

  return (
    <div className="space-y-5">
      <QuotePlannerToolbar
        rangeCopy={rangeCopy}
        categoryId={categoryId}
        categories={categories}
        busy={busy}
        canRequest={availableRequestSuppliers.length > 0}
          onCategory={(id) => { setCategoryId(id); comparisonRequest.current += 1; setComparison(null); setComparisonBusy(false); }}
        onRequest={openRequestModal}
      />
      <AwaitingQuotes requests={categoryRequests} quotes={quotes} busy={busy} onLogQuote={onLogQuote} />
      <QuoteRoundButtons roundIds={roundIds} roundNumbers={roundNumbers} comparisonBusy={comparisonBusy} comparison={comparison} comparisonError={comparisonError} onCompare={compareRound} />
      {/* The comparison appears once quotes are in; until then the suppliers who could quote are the useful list. */}
      {categoryQuotes.length || comparison ? (
        <QuoteComparisonSection
          eventId={eventId}
          categoryName={category?.name ?? "Selected category"}
          rangeCopy={rangeCopy}
          quotes={comparisonQuotes ?? categoryQuotes}
          requests={categoryRequests}
          onAskRevision={onAskRevision}
          expandedQuoteId={expandedQuoteId}
          busy={busy}
          onToggleExpanded={(id) => setExpandedQuoteId((current) => (current === id ? null : id))}
          onSelectQuote={onSelectQuote}
        />
      ) : (
        <SupplierTierColumns tierOne={tierOne} tierTwo={tierTwo} pending={pending} />
      )}
      <details className="rounded-lg border border-border bg-card px-4 py-3">
        <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">Supplier availability <span className="font-normal text-muted-foreground">· record a supplier as free or blocked on a date</span></summary>
        <div className="pt-3"><SupplierAvailabilityForm suppliers={categorySuppliers} busy={busy} onSetAvailability={onSetAvailability} /></div>
      </details>
      {modalOpen && (
        <QuoteRequestModal
          eventId={eventId}
          fileIds={fileIds}
          onFileIds={setFileIds}
          note={note}
          onNote={setNote}
          categoryName={category?.name}
          groups={requestGroups}
          selectedSupplierIds={selectedSupplierIds}
          activeRequestSupplierIds={activeRequestSupplierIds}
          deadline={deadline}
          confidentialBid={confidentialBid}
          busy={busy}
          canSubmit={selectedAvailableSupplierIds.length > 0}
          onToggle={toggleSupplier}
          onDeadline={setDeadline}
          onConfidential={setConfidentialBid}
          tier2Selected={selectedSupplierIds.some((id) => tierTwo.some((supplier) => supplier.id === id))}
          tierOverrideReason={tierOverrideReason}
          onTierOverrideReason={setTierOverrideReason}
          onClose={() => setModalOpen(false)}
          onSubmit={submitQuoteRequest}
        />
      )}
    </div>
  );
}


function SupplierAvailabilityForm({ suppliers, busy, onSetAvailability }: {
  suppliers: PrismSupplier[];
  busy: boolean;
  onSetAvailability: (supplierId: string, input: SupplierAvailabilityInput) => Promise<unknown>;
}) {
  const [availabilitySupplierId, setAvailabilitySupplierId] = useState("");
  const [availabilityDate, setAvailabilityDate] = useState("");
  const [availabilityCapacity, setAvailabilityCapacity] = useState("1");
  const [availabilityBlocked, setAvailabilityBlocked] = useState(false);
  const [availabilityNotice, setAvailabilityNotice] = useState<string | null>(null);
  return (
        <section className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
          <div className="grid gap-1 text-xs font-semibold">
            <span>Supplier availability</span>
            <Select value={availabilitySupplierId || NONE} onValueChange={(next) => setAvailabilitySupplierId(next === NONE ? "" : next)}>
              <SelectTrigger aria-label="Supplier availability supplier" className="h-10 w-full min-w-0 bg-background text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Choose supplier</SelectItem>
                {suppliers.map((supplier) => <SelectItem key={supplier.id} value={supplier.id}>{supplier.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-xs font-semibold">Available on<DatePicker aria-label="Availability date" value={availabilityDate} onValueChange={setAvailabilityDate} className="h-10 bg-white" /></label>
            <label className="grid gap-1 text-xs font-semibold">Capacity<input aria-label="Availability capacity" type="number" min="0" max="1000" step="1" value={availabilityCapacity} onChange={(event) => setAvailabilityCapacity(event.target.value)} className="h-10 rounded-md border border-border bg-background px-3 text-sm" /></label>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={availabilityBlocked} onChange={(event) => setAvailabilityBlocked(event.target.checked)} />Blocked</label>
            <Button type="button" disabled={busy || !availabilitySupplierId || !availabilityDate || !Number.isInteger(Number(availabilityCapacity)) || Number(availabilityCapacity) < 0} onClick={() => {
              setAvailabilityNotice(null);
              void onSetAvailability(availabilitySupplierId, { availableOn: availabilityDate, capacity: Number(availabilityCapacity), blocked: availabilityBlocked })
                .then((result) => setAvailabilityNotice(result ? "Availability saved for this supplier and date." : "Unable to save availability. Check the event workspace alert."))
                .catch((cause: unknown) => setAvailabilityNotice(cause instanceof Error ? cause.message : "Unable to save availability."));
            }}>Save</Button>
          </div>
          {availabilityNotice ? <p role="status" className="text-xs text-muted-foreground md:col-span-3">{availabilityNotice}</p> : null}
        </section>
  );
}

function QuoteRoundButtons({ roundIds, roundNumbers, comparisonBusy, comparison, comparisonError, onCompare }: {
  roundIds: string[];
  roundNumbers: Map<string, number | undefined>;
  comparisonBusy: boolean;
  comparison: PrismSupplierQuoteRoundComparison | null;
  comparisonError: string | null;
  onCompare: (roundId: string) => void;
}) {
  if (!roundIds.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Supplier quote rounds">
      <span className="text-xs font-semibold text-muted-foreground">Compare bid round:</span>
      {roundIds.map((roundId, index) => <Button key={roundId} type="button" variant="outline" size="sm" disabled={comparisonBusy} onClick={() => onCompare(roundId)}>{comparisonBusy ? "Loading…" : `Round ${roundNumbers.get(roundId) ?? index + 1}`}</Button>)}
      {comparison ? <span className="text-xs text-muted-foreground">Loaded {comparison.bids.length} bids from round {comparison.roundNumber}</span> : null}
      {comparisonError ? <span role="alert" className="text-xs text-destructive">{comparisonError}</span> : null}
    </div>
  );
}