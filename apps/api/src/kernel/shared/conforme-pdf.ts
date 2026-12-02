import { A4, PdfDocument, wrap, type Rgb } from './pdf-writer';
import { renderTextPdf, wrapPdfText } from './text-pdf';
import type { PrismAddendumConformeDocument, PrismConformeExecution, PrismConformeSignature, PrismSignatureMark } from '@prism/types';

type Signature = PrismConformeExecution['signatures'][number];

const C = {
  magenta: [192, 24, 103] as Rgb,
  ink: [23, 18, 22] as Rgb,
  muted: [98, 83, 92] as Rgb,
  line: [220, 214, 220] as Rgb,
  tint: [234, 238, 247] as Rgb,
  head: [210, 222, 238] as Rgb,
  free: [200, 30, 30] as Rgb,
  pen: [24, 32, 84] as Rgb,
};

const MARGIN = 56;
const CONTENT = A4.width - MARGIN * 2;
const AMOUNT_WIDTH = 120;
const SCOPE_WIDTH = CONTENT - AMOUNT_WIDTH;
const BOTTOM = A4.height - 64;

const pesos = (amount: number) => `PHP ${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function longDate(value: string) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: /^\d{4}-\d{2}-\d{2}$/.test(value) ? 'UTC' : 'Asia/Manila' }).format(date);
}

/** A drawn signature scaled into its box, or a typed one written there. */
function drawMark(doc: PdfDocument, mark: PrismSignatureMark, x: number, y: number, width: number) {
  const height = width / 3;
  if (mark.kind === 'typed') {
    doc.text(x, y + height * 0.7, mark.name, { size: 18, bold: true, color: C.pen });
    return;
  }
  for (const stroke of mark.strokes) doc.polyline(stroke.map(([px, py]) => [x + px * width, y + py * height] as const), C.pen, 1.1);
}

class Writer {
  readonly doc = new PdfDocument();
  y = 64;

  /** `footer` names the document on every page: "Conforme CF-2026-1A2B3C · version 2". */
  constructor(private readonly footer: string) {
    this.brand();
  }

  private brand() {
    this.doc.text(A4.width - MARGIN, 50, 'pmcm', { size: 30, bold: true, color: C.magenta, align: 'right' });
    this.doc.text(A4.width - MARGIN, 64, 'EVENTS MANAGEMENT', { size: 6.5, color: C.muted, align: 'right' });
    this.doc.text(MARGIN, A4.height - 36, this.footer, { size: 7.5, color: C.muted });
    this.doc.text(A4.width - MARGIN, A4.height - 36, `Page ${this.doc.pageCount}`, { size: 7.5, color: C.muted, align: 'right' });
  }

  newPage() {
    this.doc.newPage();
    this.brand();
  }

  /** Starts a new page when `needed` points would run past the bottom margin; the scope column continues on it. */
  room(needed: number, tableRow = false) {
    if (this.y + needed <= BOTTOM) return;
    this.newPage();
    this.y = 90;
    if (tableRow) this.doc.rect(MARGIN, this.y - 14, CONTENT, 1, C.line);
  }

  paragraph(text: string, options: { size?: number; bold?: boolean; color?: Rgb; x?: number; width?: number; gap?: number } = {}) {
    const size = options.size ?? 10;
    for (const line of wrap(text, options.width ?? CONTENT, size, options.bold)) {
      this.room(size + 4);
      this.doc.text(options.x ?? MARGIN, this.y, line, { size, bold: options.bold, color: options.color });
      this.y += size + 4;
    }
    this.y += options.gap ?? 0;
  }

  /** A scope-column block with an optional amount on its first line, on the tinted table body. */
  row(lines: Array<{ text: string; bold?: boolean; color?: Rgb }>, amount?: { text: string; bold?: boolean; color?: Rgb }) {
    const wrapped = lines.flatMap((line) => wrap(line.text, SCOPE_WIDTH - 20, 9.5, line.bold).map((text) => ({ ...line, text })));
    wrapped.forEach((line, index) => {
      this.room(14, true);
      this.doc.rect(MARGIN, this.y - 11, CONTENT, 14, C.tint);
      this.doc.text(MARGIN + 10, this.y, line.text, { size: 9.5, bold: line.bold, color: line.color });
      if (index === 0 && amount) this.doc.text(A4.width - MARGIN - 10, this.y, amount.text, { size: 9.5, bold: amount.bold, color: amount.color, align: 'right' });
      this.y += 14;
    });
  }

  spacer(height = 8) {
    this.room(height, true);
    this.doc.rect(MARGIN, this.y - 11, CONTENT, height, C.tint);
    this.y += height;
  }
}

type LetterClient = { companyName: string; contactName: string };

/** The date, then the company (or the contact) and who it is for. */
function letterHead(w: Writer, issuedOn: string, client: LetterClient) {
  w.y = 104;
  w.paragraph(longDate(issuedOn), { gap: 12 });
  w.paragraph(client.companyName || client.contactName, { gap: 2 });
  if (client.companyName) w.paragraph(`Attention: ${client.contactName}`, { color: C.muted, gap: 10 });
  else w.y += 10;
}

/** The shaded head of the table: what each row is, and AMOUNT on the right. */
function tableHead(w: Writer, title: string) {
  w.room(40);
  w.doc.rect(MARGIN, w.y - 4, CONTENT, 22, C.head);
  w.doc.text(MARGIN + 10, w.y + 11, title, { size: 8.5, bold: true });
  w.doc.text(A4.width - MARGIN - 10, w.y + 11, 'AMOUNT', { size: 8.5, bold: true, align: 'right' });
  w.y += 34;
}

/** Each payment term with its date ("on" or "by" it) and amount. */
function paymentTermRows(w: Writer, terms: Array<{ label: string; dueOn?: string | null; amount: number }>, preposition: 'on' | 'by') {
  for (const term of terms) {
    w.row([{ text: term.dueOn ? `${term.label}, ${preposition} ${longDate(term.dueOn)}` : term.label }], { text: pesos(term.amount), color: C.muted });
    w.spacer(4);
  }
}

/** Where to pay PMCM, when PMCM has payment details on file. */
function payToRows(w: Writer, payTo: Array<{ label: string; details: string }>) {
  if (!payTo.length) return;
  w.row([{ text: 'PAY to', bold: true }, { text: 'PMCM Events Management' }, ...payTo.map((method) => ({ text: `${method.label}: ${method.details}` }))]);
  w.spacer(12);
}

type ConformeLayout = Exclude<PrismConformeExecution['document'], { kind: 'text' }>;

/** The scope of work, each line with its amount (FREE when nothing is charged), then PMCM's notes. */
function scopeRows(w: Writer, document: ConformeLayout) {
  for (const line of document.scope) {
    w.row(
      [{ text: `${line.letter}. ${line.category}`, bold: true }, ...line.items.map((item) => ({ text: item }))],
      line.amount === 0 ? { text: 'FREE', bold: true, color: C.free } : { text: pesos(line.amount) },
    );
    w.spacer();
  }
  for (const note of document.notes) {
    w.row([{ text: `Note: ${note}`, color: C.muted }]);
    w.spacer();
  }
}

/**
 * UAT 5.1: the conforme as PMCM sends it. Page one: date, client, event, the scope of work with amounts, notes, payment
 * terms, VAT, the total, where to pay and PMCM's signature. The last page is the conforme the client signs.
 */
export function renderConformePdf(execution: Pick<PrismConformeExecution, 'document' | 'documentSha256' | 'templateVersion' | 'signatures'>): Buffer {
  const document = execution.document;
  if (document.kind === 'text') {
    return renderTextPdf([...wrapPdfText(document.text), '', `Version ${execution.templateVersion}`, `Document SHA-256: ${execution.documentSha256}`]);
  }
  const w = new Writer(`Conforme ${document.number} · version ${document.version}`);
  letterHead(w, document.issuedOn, document.client);
  w.paragraph(`Event: ${document.event.name.toUpperCase()} on ${longDate(document.event.date)}`, { bold: true, gap: 4 });
  w.paragraph(document.event.description + (document.proposal.option ? ` (Option ${document.proposal.option})` : ''), { color: C.muted, gap: 14 });

  tableHead(w, 'SCOPE OF WORK');
  scopeRows(w, document);
  paymentTermRows(w, document.paymentTerms, 'on');
  w.spacer();
  w.row([{ text: 'Subtotal' }], { text: pesos(document.subtotal) });
  if (document.vatRate > 0) w.row([{ text: `${Math.round(document.vatRate * 100)}% VAT` }], { text: pesos(document.vatAmount) });
  w.row([{ text: 'TOTAL', bold: true }], { text: pesos(document.total), bold: true });
  w.spacer(12);
  payToRows(w, document.payTo);

  approvedBy(w, execution.signatures.find((signature) => signature.actorRole === 'pmcm'));
  conformePage(w, document.client.companyName, execution.signatures.find((signature) => signature.actorRole === 'client'), execution.documentSha256);
  return w.doc.toBuffer();
}

/** PMCM's "Approved by": the drawn or typed signature, the date, and the signer's name, title and phone. */
function approvedBy(w: Writer, pmcm: PrismConformeSignature | undefined) {
  w.room(150);
  w.y += 10;
  w.doc.text(MARGIN, w.y, 'Approved by:', { size: 9.5, color: C.muted });
  w.y += 8;
  if (pmcm?.mark) drawMark(w.doc, pmcm.mark, MARGIN + 6, w.y, 170);
  w.y += 66;
  if (!pmcm) return;
  w.doc.text(MARGIN + 260, w.y - 6, longDate(pmcm.signedAt), { size: 9.5, color: C.muted, align: 'right' });
  w.paragraph(pmcm.actorName, { size: 9.5 });
  if (pmcm.title) w.paragraph(pmcm.title, { size: 9.5 });
  w.paragraph('PMCM Events Management', { size: 9.5 });
  if (pmcm.phone) w.paragraph(pmcm.phone, { size: 9.5 });
}

/** The conforme page the client signs, filled in once they have. */
function conformePage(w: Writer, companyName: string, client: PrismConformeSignature | undefined, documentSha256: string) {
  w.newPage();
  w.y = 130;
  w.doc.text(A4.width / 2, w.y, 'CONFORME', { size: 16, bold: true, align: 'center' });
  w.y += 40;
  const fields: Array<[string, string]> = [
    ['Company name', companyName || '—'],
    ['Company address', client?.companyAddress ?? ''],
    ['Representative', client?.actorName ?? ''],
    ['Designation', client?.title ?? ''],
  ];
  for (const [label, value] of fields) {
    w.doc.text(MARGIN, w.y, `${label}:`, { size: 9.5, bold: true, color: C.muted });
    const lines = value ? wrap(value, CONTENT - 130, 10) : [''];
    lines.forEach((line, index) => w.doc.text(MARGIN + 130, w.y + index * 14, line, { size: 10 }));
    if (!value) w.doc.line(MARGIN + 130, w.y + 3, A4.width - MARGIN, w.y + 3, C.line);
    w.y += lines.length * 14 + 12;
  }
  w.doc.text(MARGIN, w.y, 'Signature:', { size: 9.5, bold: true, color: C.muted });
  if (client?.mark) drawMark(w.doc, client.mark, MARGIN + 130, w.y - 8, 180);
  else w.doc.line(MARGIN + 130, w.y + 50, MARGIN + 330, w.y + 50, C.line);
  w.y += 80;
  w.doc.text(MARGIN, w.y, 'Date:', { size: 9.5, bold: true, color: C.muted });
  if (client) w.doc.text(MARGIN + 130, w.y, longDate(client.signedAt), { size: 10 });
  else w.doc.line(MARGIN + 130, w.y + 3, MARGIN + 330, w.y + 3, C.line);
  w.y += 40;
  w.doc.text(MARGIN, w.y, `Document SHA-256: ${documentSha256}`, { size: 7, color: C.muted });
}

const signedPesos = (amount: number) => `${amount < 0 ? '-' : ''}${pesos(Math.abs(amount))}`;

type AddendumLayout = Exclude<PrismAddendumConformeDocument, { kind: 'text' }>;
type AddendumLine = AddendumLayout['lines'][number];

/** A line's amount: none for a note, WAIVED for a waived charge, or a signed peso figure. */
function addendumAmount(line: AddendumLine): { text: string; color?: Rgb } | undefined {
  if (line.amount === null) return undefined;
  if (line.waived) return { text: `WAIVED ${pesos(line.amount)}`, color: C.muted };
  return { text: signedPesos(line.amount) };
}

function addendumLineRows(w: Writer, lines: AddendumLine[]) {
  for (const line of lines) {
    w.row([{ text: line.label, bold: true }, ...(line.detail ? [{ text: line.detail, color: C.muted }] : [])], addendumAmount(line));
    w.spacer();
  }
}

/** VAT when charged, the total due (or the change to the total), and for a change the conforme total before and after. */
function addendumTotals(w: Writer, document: AddendumLayout, postEvent: boolean) {
  if (document.vatRate > 0) {
    w.row([{ text: 'Subtotal' }], { text: signedPesos(document.subtotal) });
    w.row([{ text: `${Math.round(document.vatRate * 100)}% VAT` }], { text: signedPesos(document.vatAmount) });
  }
  w.row([{ text: postEvent ? 'TOTAL DUE' : 'CHANGE TO THE TOTAL', bold: true }], { text: signedPesos(document.total), bold: true });
  if (!postEvent && document.previousTotal !== null && document.newTotal !== null) {
    w.row([{ text: 'Conforme total', color: C.muted }], { text: `${pesos(document.previousTotal)} -> ${pesos(document.newTotal)}`, color: C.muted });
  }
  w.spacer(12);
}

/** What the addendum is: a post-event addendum, or a change to the conforme with its title, and the event. */
function addendumTitle(w: Writer, document: AddendumLayout, postEvent: boolean) {
  w.paragraph(postEvent ? 'POST-EVENT ADDENDUM TO THE CONFORME' : `ADDENDUM TO THE CONFORME: ${document.title.toUpperCase()}`, { bold: true, gap: 4 });
  w.paragraph(`${document.event.name} on ${longDate(document.event.date)}${document.summary ? ` · ${document.summary}` : ''}`, { color: C.muted, gap: 14 });
}

/**
 * UAT CON-3/CON-4: an addendum to the conforme as a PDF in the same layout: what changes or is charged (a waived charge
 * shows its amount as WAIVED), VAT, the total and, for a change, the conforme total before and after; then PMCM's
 * approval and the client's conforme page.
 */
export function renderAddendumPdf(input: { document: PrismAddendumConformeDocument; documentSha256: string; versionNumber: number; signatures: PrismConformeSignature[] }): Buffer {
  const document = input.document;
  if (document.kind === 'text') {
    return renderTextPdf([...wrapPdfText(document.text), '', `Version ${input.versionNumber}`, `Document SHA-256: ${input.documentSha256}`]);
  }
  const postEvent = document.purpose === 'post_event';
  const w = new Writer(`${postEvent ? 'Post-event addendum' : 'Addendum'} ${document.number}`);
  letterHead(w, document.issuedOn, document.client);
  addendumTitle(w, document, postEvent);

  tableHead(w, postEvent ? 'CHARGES AND WAIVERS' : 'WHAT CHANGES');
  addendumLineRows(w, document.lines);
  addendumTotals(w, document, postEvent);
  paymentTermRows(w, document.paymentTerms, 'by');
  if (document.payTo.length) w.spacer(8);
  payToRows(w, document.payTo);
  approvedBy(w, input.signatures.find((signature) => signature.actorRole === 'pmcm'));
  conformePage(w, document.client.companyName, input.signatures.find((signature) => signature.actorRole === 'client'), input.documentSha256);
  return w.doc.toBuffer();
}
