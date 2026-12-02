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
  fileObjectIds?: string[];
  note?: string;
}) => Promise<void>;

export type SupplierQuoteSelectHandler = (quoteId: string) => Promise<void>;
