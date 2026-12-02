export type SupplierQuoteWindow = "open" | "asked" | "closed";

const CLOSED_REQUEST = new Set(["selected", "closed", "expired"]);
const LOCKED_QUOTE = new Set(["selected", "locked", "not_selected"]);
const QUOTING_REQUEST = new Set(["open", "submitted", "revised", "revision_requested"]);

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
  if (!input.dueDate || now.getTime() <= manilaDayEnd(input.dueDate).getTime()) return "open";
  return "closed";
}

export const SUPPLIER_AWAITING_CONFORME = "awaiting_conforme";

export function supplierFacingAssignmentStatus(request: { status: string; assignmentStatus: string }, clientPortalStatus: string | null | undefined): string {
  if (request.status === "selected" && request.assignmentStatus === "pending_confirmation" && clientPortalStatus !== "unlocked") return SUPPLIER_AWAITING_CONFORME;
  return request.assignmentStatus;
}
