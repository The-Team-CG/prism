import type { PrismSupplier, PrismSupplierQuoteRequest } from "@prism/types";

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
  /** The current version of the quote, and the amount of the one before it. */
  revisionNumber?: number;
  previousAmount?: number | null;
  selectedAt?: string | null;
  createdAt: string;
};

export type SupplierQuoteRequestRow = PrismSupplierQuoteRequest;

export type SupplierRequestHandler = (input: {
  categoryId: string;
  supplierIds: string[];
  confidentialBid: boolean;
  deadline?: string;
  /** UAT PRO-4: event files every supplier in the round can download from their quote link. */
  fileObjectIds?: string[];
  /** What PMCM wants the suppliers to know; optional. */
  note?: string;
}) => Promise<void>;

export type SupplierQuoteSelectHandler = (quoteId: string) => Promise<void>;
