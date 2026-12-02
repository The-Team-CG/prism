import type { PrismConformeQuotation, PrismConformeQuotationSource } from "./schemas/conforme-document.js";

export const CONFORME_VAT_RATE = 0.12;

export const DEFAULT_CONFORME_NOTES: readonly string[] = [
  "Crew meals (breakfast, lunch and dinner) are provided by the client, or refunded after the event at PHP 200 per pack.",
];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function scopeItem(item: { description: string; quantity: number }) {
  return item.quantity > 1 ? `${item.description} (${item.quantity})` : item.description;
}

function daysBefore(day: string, days: number) {
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function buildConformeQuotation(
  source: PrismConformeQuotationSource,
  choices: { vatEnabled: boolean; notes: readonly string[] },
): PrismConformeQuotation {
  const subtotal = source.categories.reduce((sum, category) => sum + category.subtotal, 0);
  const vatRate = choices.vatEnabled ? CONFORME_VAT_RATE : 0;
  const vatAmount = Math.round(subtotal * vatRate);
  const total = subtotal + vatAmount;
  const downPayment = Math.round(total / 2);
  const venue = source.event.venue.trim();
  return {
    kind: "quotation",
    number: source.number,
    version: source.version,
    issuedOn: source.issuedOn,
    client: source.client,
    event: {
      name: source.event.name,
      date: source.event.date,
      venue,
      description: `${source.proposal.title} for ${source.event.name}${venue ? ` at ${venue}` : ""}`,
    },
    proposal: { versionNumber: source.proposal.versionNumber, option: source.proposal.option },
    scope: source.categories.map((category, index) => ({
      letter: LETTERS[index] ?? String(index + 1),
      category: category.category,
      items: category.items.map(scopeItem),
      amount: category.subtotal,
    })),
    notes: choices.notes.map((note) => note.trim()).filter(Boolean),
    paymentTerms: [
      { label: "50% down payment, due upon confirmation", dueOn: null, amount: downPayment },
      { label: "50% full payment, due 7 days before the event", dueOn: daysBefore(source.event.date, 7), amount: total - downPayment },
    ],
    subtotal,
    vatRate,
    vatAmount,
    total,
    payTo: source.payTo,
  };
}

export const SIGNATURE_PAD_ASPECT = 3;

export function conformeNumber(inquiryId: string, issuedOn: string) {
  const reference = inquiryId.replace(/^[a-z]+_/i, "").replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase();
  return `CF-${issuedOn.slice(0, 4)}-${reference}`;
}

export function manilaToday(now = new Date()) {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function vatOn(amount: number, vatRate: number) {
  return Math.round(amount * vatRate);
}
