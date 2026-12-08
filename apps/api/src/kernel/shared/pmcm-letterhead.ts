import { A4, PdfDocument, pngImage, wrap, type Rgb } from './pdf-writer';
import { PMCM_LOGO_PNG } from './pmcm-logo';

export const C = {
  ink: [23, 18, 22] as Rgb,
  muted: [98, 83, 92] as Rgb,
  line: [220, 214, 220] as Rgb,
  tint: [234, 238, 247] as Rgb,
  head: [210, 222, 238] as Rgb,
  free: [200, 30, 30] as Rgb,
  pen: [24, 32, 84] as Rgb,
};

const LOGO_GRADIENT: readonly Rgb[] = [[240, 144, 36], [238, 68, 56], [233, 30, 120], [150, 92, 168], [62, 160, 214]];
const GRADIENT_SLICES = 96;
const LOGO = pngImage(PMCM_LOGO_PNG.base64);
const LOGO_WIDTH = 118;
const LOGO_HEIGHT = (LOGO_WIDTH * LOGO.height) / LOGO.width;

export const MARGIN = 56;
export const CONTENT = A4.width - MARGIN * 2;
const AMOUNT_WIDTH = 120;
const SCOPE_WIDTH = CONTENT - AMOUNT_WIDTH;
const BOTTOM = A4.height - 64;

export const pesos = (amount: number) => `PHP ${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function longDate(value: string) {
  const calendarDay = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(calendarDay ? `${value}T00:00:00Z` : value);
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: calendarDay ? 'UTC' : 'Asia/Manila' }).format(date);
}

function gradientColour(position: number): Rgb {
  const scaled = position * (LOGO_GRADIENT.length - 1);
  const from = LOGO_GRADIENT[Math.floor(scaled)];
  const to = LOGO_GRADIENT[Math.min(Math.ceil(scaled), LOGO_GRADIENT.length - 1)];
  const mix = scaled - Math.floor(scaled);
  return [0, 1, 2].map((channel) => Math.round(from[channel] + (to[channel] - from[channel]) * mix)) as unknown as Rgb;
}

function gradientStrip(doc: PdfDocument, height: number) {
  const slice = A4.width / GRADIENT_SLICES;
  for (let index = 0; index < GRADIENT_SLICES; index += 1) doc.rect(index * slice, 0, slice + 0.5, height, gradientColour(index / (GRADIENT_SLICES - 1)));
}

export function drawPmcmLetterhead(doc: PdfDocument, margin = MARGIN) {
  gradientStrip(doc, 5);
  doc.image(LOGO, A4.width - margin - LOGO_WIDTH, 30, LOGO_WIDTH, LOGO_HEIGHT);
}

export class PmcmDocumentWriter {
  readonly doc = new PdfDocument();
  y = 64;
  private readonly footer: string;

  constructor(footer: string) {
    this.footer = footer;
    this.brand();
  }

  private brand() {
    drawPmcmLetterhead(this.doc);
    this.doc.text(MARGIN, A4.height - 36, this.footer, { size: 7.5, color: C.muted });
    this.doc.text(A4.width - MARGIN, A4.height - 36, `Page ${this.doc.pageCount}`, { size: 7.5, color: C.muted, align: 'right' });
  }

  newPage() {
    this.doc.newPage();
    this.brand();
  }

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

export function tableHead(w: PmcmDocumentWriter, title: string) {
  w.room(40);
  w.doc.rect(MARGIN, w.y - 4, CONTENT, 22, C.head);
  w.doc.text(MARGIN + 10, w.y + 11, title, { size: 8.5, bold: true });
  w.doc.text(A4.width - MARGIN - 10, w.y + 11, 'AMOUNT', { size: 8.5, bold: true, align: 'right' });
  w.y += 34;
}
