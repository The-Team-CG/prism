import {
  INQUIRY_REPLY_HOURS,
  type InquiryCorrectableField,
  type InquiryReplyPriority,
  type PrismInquiry,
  type PrismInquiryDetailChange,
} from "@prism/types";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const FAR_FUTURE_DAYS = 2 * 365;
const SOON_DAYS = 14;
const LEGACY_NOTES_MARKER = "\nClient notes:\n";
const LEGACY_NO_NOTES = "No additional notes provided.";

export interface InquiryReplyBy {
  dueAt: Date;
  overdue: boolean;
  priority: InquiryReplyPriority;
}

function replyPriorityOf(value?: string | null): InquiryReplyPriority {
  return value === "Urgent" || value === "Date-sensitive" ? value : "Standard";
}

export function inquiryReplyBy(inquiry: Pick<PrismInquiry, "status" | "createdAt" | "replyPriority">, now = new Date()): InquiryReplyBy | null {
  if (inquiry.status !== "new") return null;
  const received = new Date(inquiry.createdAt).getTime();
  if (!Number.isFinite(received)) return null;
  const priority = replyPriorityOf(inquiry.replyPriority);
  const dueAt = new Date(received + INQUIRY_REPLY_HOURS[priority] * HOUR_MS);
  return { dueAt, overdue: dueAt.getTime() < now.getTime(), priority };
}

export function inquiryClientNotes(message: string): string {
  const marker = message.indexOf(LEGACY_NOTES_MARKER);
  const notes = (marker >= 0 ? message.slice(marker + LEGACY_NOTES_MARKER.length) : message).trim();
  return notes === LEGACY_NO_NOTES ? "" : notes;
}

function daysUntil(dateKey: string, now: Date): number | null {
  const date = new Date(`${dateKey.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((date.getTime() - today.getTime()) / DAY_MS);
}

export function inquiryDateLooksWrong(eventDate: string, now = new Date()): boolean {
  const days = daysUntil(eventDate, now);
  return days !== null && (days > FAR_FUTURE_DAYS || days < 0);
}

function dateCheck(eventDate: string, now: Date): string | null {
  const days = daysUntil(eventDate, now);
  if (days === null) return null;
  if (days > FAR_FUTURE_DAYS) return `The event is ${Math.floor(days / 365)} years away. Check the year with the client.`;
  if (days < 0) return "The event date has passed.";
  if (days <= SOON_DAYS) return `The event is ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}. Confirm PMCM can still deliver.`;
  return null;
}

export function inquiryChecks(
  inquiry: Pick<PrismInquiry, "eventDate" | "phone" | "expectedGuests" | "budgetRange" | "venueCity" | "venueStatus">,
  now = new Date(),
): string[] {
  const missing = [
    inquiry.phone ? null : "a phone number",
    inquiry.expectedGuests ? null : "a guest count",
    inquiry.budgetRange && inquiry.budgetRange !== "TBD / Flexible" ? null : "a budget",
    inquiry.venueCity || inquiry.venueStatus === "Not applicable yet" ? null : "a venue or city",
  ].filter((item): item is string => Boolean(item));
  return [
    dateCheck(inquiry.eventDate, now),
    missing.length ? `The client did not give ${joinWords(missing)}.` : null,
  ].filter((item): item is string => Boolean(item));
}

function joinWords(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

export function inquiryOriginals(history: PrismInquiryDetailChange[]): Partial<Record<InquiryCorrectableField, string>> {
  const originals: Partial<Record<InquiryCorrectableField, string>> = {};
  const oldestFirst = [...history].sort((a, b) => a.changedAt.localeCompare(b.changedAt) || a.id.localeCompare(b.id));
  for (const change of oldestFirst) originals[change.field] ??= change.fromValue;
  return originals;
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
