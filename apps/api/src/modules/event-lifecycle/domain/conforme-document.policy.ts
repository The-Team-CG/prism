import { createHash } from 'node:crypto';
import { CONFORME_VAT_RATE, vatOn, type PrismAddendumDocument, type PrismConformeDocument, type PrismConformeQuotation } from '@prism/types';

/** JSON with object keys sorted, so the same document always reads, and hashes, the same once stored as jsonb. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

/** What the signed conforme fixes on the event, for billing to issue exactly. */
export function contractAmounts(quotation: PrismConformeQuotation) {
  return { contractSubtotal: quotation.subtotal, contractVatAmount: quotation.vatAmount, contractTotal: quotation.total };
}

/** The VAT rate the event's conforme carried: 12% when its signed amounts include VAT. */
export function eventVatRate(event: { contractVatAmount: number | null }) {
  return event.contractVatAmount ? CONFORME_VAT_RATE : 0;
}

type ContractChange = { key: string; before: unknown; after: unknown };

function readable(value: unknown): string {
  if (value === null || value === undefined) return 'none';
  if (typeof value === 'object') {
    const entry = value as Record<string, unknown>;
    const name = entry.label ?? entry.name ?? entry.title ?? entry.description;
    const amount = typeof entry.amount === 'number' ? ` (PHP ${entry.amount.toLocaleString('en-PH')})` : '';
    if (typeof name === 'string') return `${name}${amount}`;
    return Object.entries(entry).filter(([key]) => key !== 'id').map(([key, item]) => `${key} ${readable(item)}`).join(', ');
  }
  return String(value);
}

function changeLine(change: ContractChange): PrismAddendumDocument['lines'][number] {
  const label = change.key.replace(/[_-]+/g, ' ').replace(/^\w/, (first) => first.toUpperCase());
  const detail = change.before == null ? `Added: ${readable(change.after)}`
    : change.after == null ? `Removed: ${readable(change.before)}`
      : `${readable(change.before)} → ${readable(change.after)}`;
  return { label, detail, amount: null, waived: false };
}

/**
 * UAT CON-3: the change addendum in the conforme's format. Its scope changes read as lines; the price change is billed
 * with VAT when the conforme carried VAT, and moves the signed total from the previous total to the new one.
 */
export function buildChangeAddendumDocument(input: {
  number: string;
  version: number;
  issuedOn: string;
  title: string;
  summary: string;
  conforme: PrismConformeDocument | null;
  client: PrismAddendumDocument['client'];
  event: PrismAddendumDocument['event'];
  changes: ContractChange[];
  financialDelta: number;
  previousTotal: number | null;
  vatRate: number;
}): PrismAddendumDocument {
  const vatAmount = vatOn(input.financialDelta, input.vatRate);
  const total = input.financialDelta + vatAmount;
  const quotation = input.conforme?.kind === 'quotation' ? input.conforme : null;
  return {
    kind: 'addendum',
    purpose: 'change',
    number: input.number,
    version: input.version,
    issuedOn: input.issuedOn,
    title: input.title,
    summary: input.summary,
    client: input.client,
    event: { ...input.event, venue: input.event.venue || quotation?.event.venue || '' },
    lines: [
      ...input.changes.map(changeLine),
      ...(input.financialDelta !== 0 ? [{ label: 'Price change', detail: input.summary || input.title, amount: input.financialDelta, waived: false }] : []),
    ],
    previousTotal: input.previousTotal,
    subtotal: input.financialDelta,
    vatRate: input.vatRate,
    vatAmount,
    total,
    newTotal: input.previousTotal === null ? null : input.previousTotal + total,
    paymentTerms: total > 0 ? [{ label: 'Added to your billing statement', dueOn: null, amount: total }] : [],
    payTo: quotation?.payTo ?? [],
  };
}
