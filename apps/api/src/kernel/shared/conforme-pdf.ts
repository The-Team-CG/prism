import { A4, PdfDocument, wrap, type Rgb } from './pdf-writer';
import { C, CONTENT, MARGIN, PmcmDocumentWriter as Writer, longDate, pesos, tableHead } from './pmcm-letterhead';
import { renderTextPdf, wrapPdfText } from './text-pdf';
import type { PrismAddendumConformeDocument, PrismConformeExecution, PrismConformeSignature, PrismSignatureMark } from '@prism/types';

type Signature = PrismConformeExecution['signatures'][number];

function drawMark(doc: PdfDocument, mark: PrismSignatureMark, x: number, y: number, width: number) {
  const height = width / 3;
  if (mark.kind === 'typed') {
    doc.text(x, y + height * 0.7, mark.name, { size: 18, bold: true, color: C.pen });
    return;
  }
  for (const stroke of mark.strokes) doc.polyline(stroke.map(([px, py]) => [x + px * width, y + py * height] as const), C.pen, 1.1);
}

type LetterClient = { companyName: string; contactName: string };

function letterHead(w: Writer, issuedOn: string, client: LetterClient) {
  w.y = 104;
  w.paragraph(longDate(issuedOn), { gap: 12 });
  w.paragraph(client.companyName || client.contactName, { gap: 2 });
  if (client.companyName) w.paragraph(`Attention: ${client.contactName}`, { color: C.muted, gap: 10 });
  else w.y += 10;
}

function paymentTermRows(w: Writer, terms: Array<{ label: string; dueOn?: string | null; amount: number }>, preposition: 'on' | 'by') {
  for (const term of terms) {
    w.row([{ text: term.dueOn ? `${term.label}, ${preposition} ${longDate(term.dueOn)}` : term.label }], { text: pesos(term.amount), color: C.muted });
    w.spacer(4);
  }
}

function payToRows(w: Writer, payTo: Array<{ label: string; details: string }>) {
  if (!payTo.length) return;
  w.row([{ text: 'PAY to', bold: true }, { text: 'PMCM Events Management' }, ...payTo.map((method) => ({ text: `${method.label}: ${method.details}` }))]);
  w.spacer(12);
}

type ConformeLayout = Exclude<PrismConformeExecution['document'], { kind: 'text' }>;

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

export function renderConformePdf(execution: Pick<PrismConformeExecution, 'document' | 'documentSha256' | 'templateVersion' | 'signatures'>): Buffer {
  const document = execution.document;
  if (document.kind === 'text') {
    return renderTextPdf([...wrapPdfText(document.text), '', `Version ${execution.templateVersion}`, `Document SHA-256: ${execution.documentSha256}`]);
  }
  const w = new Writer(`Conforme ${document.number} · version ${document.version}`);
  letterHead(w, document.issuedOn, document.client);
  const option = document.proposal.option ? ` · Option ${document.proposal.option}` : '';
  w.paragraph(`Event: ${document.event.name.toUpperCase()} on ${longDate(document.event.date)}${option}`, { bold: true, gap: 14 });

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

function addendumTitle(w: Writer, document: AddendumLayout, postEvent: boolean) {
  w.paragraph(postEvent ? 'POST-EVENT ADDENDUM TO THE CONFORME' : `ADDENDUM TO THE CONFORME: ${document.title.toUpperCase()}`, { bold: true, gap: 4 });
  w.paragraph(`${document.event.name} on ${longDate(document.event.date)}${document.summary ? ` · ${document.summary}` : ''}`, { color: C.muted, gap: 14 });
}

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
