import { Truck } from "lucide-react";

import type { AddSupplierQuoteInput, AskQuoteRevisionInput, PrismSupplier, PrismSupplierCategory, PrismSupplierQuoteRoundComparison, SupplierAvailabilityInput } from "@prism/types";
import { SupplierQuotePlanner } from "./supplier-quote-planner";
import type { SupplierQuoteRequestRow, SupplierQuoteRow, SupplierQuoteSelectHandler, SupplierRequestHandler } from "@/features/pmcm-kit";
import { Panel } from "@/features/pmcm-kit";

export function EventSuppliersTab({
  eventId,
  categories,
  suppliers,
  requests,
  quotes,
  busy,
  onRequestQuotes,
  onSelectQuote,
  onLogQuote,
  onCompareRound,
  onSetAvailability,
  onAskRevision,
}: {
  eventId: string;
  categories: PrismSupplierCategory[];
  suppliers: PrismSupplier[];
  requests: SupplierQuoteRequestRow[];
  quotes: SupplierQuoteRow[];
  busy: boolean;
  onRequestQuotes: SupplierRequestHandler;
  onSelectQuote: SupplierQuoteSelectHandler;
  onLogQuote: (input: AddSupplierQuoteInput) => Promise<boolean>;
  onCompareRound: (roundId: string) => Promise<PrismSupplierQuoteRoundComparison>;
  onSetAvailability: (supplierId: string, input: SupplierAvailabilityInput) => Promise<unknown>;
  onAskRevision: (quoteId: string, input: AskQuoteRevisionInput) => Promise<boolean>;
}) {
  return (
    <Panel title="Supplier desk" icon={Truck}>
      <SupplierQuotePlanner
        eventId={eventId}
        categories={categories}
        suppliers={suppliers}
        requests={requests}
        quotes={quotes}
        onRequestQuotes={onRequestQuotes}
        onSelectQuote={onSelectQuote}
        onLogQuote={onLogQuote}
        onCompareRound={onCompareRound}
        onSetAvailability={onSetAvailability}
        onAskRevision={onAskRevision}
        busy={busy}
      />
    </Panel>
  );
}
