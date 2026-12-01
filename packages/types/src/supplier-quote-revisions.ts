/**
 * When a supplier may change their quote. Until the quote deadline they update it freely: nothing is decided yet, so
 * the latest version is their offer. After the deadline it is locked unless PMCM asks for a revised quote; each ask
 * takes one answer before its own due date. A selected or closed request never changes again.
 */
export type SupplierQuoteWindow = "open" | "asked" | "closed";

const CLOSED_REQUEST = new Set(["selected", "closed", "expired"]);
const LOCKED_QUOTE = new Set(["selected", "locked", "not_selected"]);
const QUOTING_REQUEST = new Set(["open", "submitted", "revised", "revision_requested"]);

/** The end of a Philippine calendar day: a quote deadline runs through it. */
export function manilaDayEnd(value: string | Date): Date {
  const day = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : new Date(new Date(value).getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return new Date(`${day}T23:59:59.999+08:00`);
}

export function supplierQuoteWindow(
  input: { status: string; dueDate?: string | Date | null; revisionDueAt?: string | Date | null; quoteStatus?: string | null },
  now: Date = new Date(),
): SupplierQuoteWindow {
  if (CLOSED_REQUEST.has(input.status) || LOCKED_QUOTE.has(input.quoteStatus ?? "")) return "closed";
  if (!QUOTING_REQUEST.has(input.status)) return "closed";
  if (input.status === "revision_requested" && input.revisionDueAt && now.getTime() <= new Date(input.revisionDueAt).getTime()) return "asked";
  // An ask that lapsed unanswered leaves the quote as it stands; until the deadline the supplier may still update it.
  if (!input.dueDate || now.getTime() <= manilaDayEnd(input.dueDate).getTime()) return "open";
  return "closed";
}

/** A selected supplier PMCM priced the proposal with, while the client has not signed the conforme yet. */
export const SUPPLIER_AWAITING_CONFORME = "awaiting_conforme";

/**
 * The booking state a supplier sees. PMCM selects quotes to price the proposal, but the supplier is only booked, and
 * asked to confirm, once the client signs the conforme and the event opens (`clientPortalStatus` "unlocked").
 */
export function supplierFacingAssignmentStatus(request: { status: string; assignmentStatus: string }, clientPortalStatus: string | null | undefined): string {
  if (request.status === "selected" && request.assignmentStatus === "pending_confirmation" && clientPortalStatus !== "unlocked") return SUPPLIER_AWAITING_CONFORME;
  return request.assignmentStatus;
}
