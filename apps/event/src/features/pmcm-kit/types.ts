import type { PrismSupplier, PrismSupplierQuoteRequest, PrismSupplierQuoteVersion } from "@prism/types";

export type SupplierQuoteRow = {
  id: string;
  requestId?: string;
  supplierId?: string;
  categoryId?: string;
  supplierName: string;
  category: string;
  amount: number;
  inclusions: string[];
  paymentTerms: string;
  notes: string;
  acceptableMin?: number | null;
  acceptableMax?: number | null;
  outsideAcceptableRange: boolean;
  status: string;
  selectedAt?: string | null;
  createdAt: string;
  revisionNumber?: number;
  /** Every saved version, oldest first; the row's own fields are the latest. */
  versions?: PrismSupplierQuoteVersion[];
};

export type SupplierQuoteRequestRow = PrismSupplierQuoteRequest;

export type SupplierRequestHandler = (input: {
  categoryId: string;
  supplierIds: string[];
  confidentialBid: boolean;
  deadline?: string;
}) => Promise<void>;

export type SupplierQuoteSelectHandler = (quoteId: string) => Promise<void>;
