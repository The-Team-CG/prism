import type { PrismSupplier, PrismSupplierQuote, PrismSupplierQuoteRequest, PrismSupplierReadinessBoard, PrismSupplierWorkspace } from "@prism/types";

export type {
  PrismSupplier,
  PrismSupplierQuote,
  PrismSupplierQuoteRequest,
  PrismSupplierReadinessBoard,
};

export type SupplierWorkspace = PrismSupplierWorkspace;

export type SupplierWorkspaceStatus = "idle" | "loading" | "success" | "error";

export const SUPPLIER_DASHBOARD_SECTIONS = [
  "dashboard",
  "requests",
  "bookings",
  "calendar",
  "quotations",
  "messages",
  "files",
  "payments",
  "profile",
  "privacy",
  "account",
  "notifications",
  "support",
] as const;

export type SupplierDashboardSection = (typeof SUPPLIER_DASHBOARD_SECTIONS)[number];

export function isSupplierDashboardSection(value: string): value is SupplierDashboardSection {
  return (SUPPLIER_DASHBOARD_SECTIONS as readonly string[]).includes(value);
}

/** Each section has its own URL, so refresh, back and shared links keep the supplier where they were. */
export function supplierSectionHref(section: SupplierDashboardSection) {
  return section === "dashboard" ? "/dashboard" : `/dashboard/${section}`;
}

/** A booking's own page. */
export function supplierBookingPageHref(requestId: string) {
  return `/dashboard/bookings/${encodeURIComponent(requestId)}`;
}

/** Links straight to one request (which opens on arrival) or one booking's own page. */
export function supplierWorkTargetHref(section: "requests" | "bookings", requestId: string) {
  return section === "bookings" ? supplierBookingPageHref(requestId) : `${supplierSectionHref(section)}#supplier-work-${encodeURIComponent(requestId)}`;
}

export type QuoteFormState = {
  amount: string;
  inclusions: string;
  paymentTerms: string;
  notes: string;
};

export type QuoteSubmitInput = {
  amount: number;
  inclusions: string[];
  paymentTerms: string;
  notes: string;
};

export type WorkspaceDerived = {
  quoteByRequest: Map<string, PrismSupplierQuote>;
  openRequests: PrismSupplierQuoteRequest[];
  selectedRequests: PrismSupplierQuoteRequest[];
  selectedQuotes: PrismSupplierQuote[];
  quoteNeedingSubmission: number;
  handoffPending: number;
  needsActionCount: number;
  eventsThisMonth: number;
};

export type BookingStep = {
  label: string;
  done: boolean;
  meta: string;
};

export type SectionMeta = {
  title: string;
  description: string;
};
