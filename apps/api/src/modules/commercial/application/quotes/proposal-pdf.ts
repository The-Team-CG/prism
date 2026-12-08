import { PMCM_DOCUMENT_COLORS as C, PmcmDocumentWriter, pmcmLongDate, pmcmPesos, pmcmTableHead } from '@prism/kernel/shared';
import { proposalTextSections, type PrismProposalPackage } from '@prism/types';

type ProposalPdfInput = { eventName: string; versionNumber: number; title: string; summary: string; revisionNote: string; packages: PrismProposalPackage[]; issuedAt: Date };

function itemLine(item: PrismProposalPackage['categories'][number]['items'][number]) {
  return item.quantity === 1 ? item.description : `${item.description} x ${item.quantity}`;
}

function summarySections(w: PmcmDocumentWriter, summary: string) {
  for (const section of proposalTextSections(summary)) {
    if (section.heading) w.paragraph(section.heading, { bold: true, gap: 2 });
    for (const paragraph of section.paragraphs) {
      for (const line of paragraph.split('\n')) w.paragraph(line);
      w.y += 8;
    }
  }
  w.y += 6;
}

function packageTable(w: PmcmDocumentWriter, pkg: PrismProposalPackage, heading: string) {
  pmcmTableHead(w, heading);
  for (const category of pkg.categories) {
    w.row(
      [{ text: category.category, bold: true }, ...category.items.map((item) => ({ text: itemLine(item) }))],
      category.subtotal === 0 ? { text: 'FREE', bold: true, color: C.free } : { text: pmcmPesos(category.subtotal) },
    );
    w.spacer();
  }
  w.row([{ text: 'TOTAL', bold: true }], { text: pmcmPesos(pkg.total), bold: true });
  w.spacer(12);
}

export function renderProposalPdf(input: ProposalPdfInput) {
  const w = new PmcmDocumentWriter(`Proposal for ${input.eventName} · version ${input.versionNumber}`);
  w.y = 104;
  w.paragraph(pmcmLongDate(input.issuedAt.toISOString()), { gap: 12 });
  w.paragraph(`Proposal: ${input.eventName.toUpperCase()}`, { bold: true, gap: 4 });
  w.paragraph(`${input.title} · version ${input.versionNumber}`, { color: C.muted, gap: 14 });
  if (input.revisionNote.trim()) w.paragraph(`Changed in this version: ${input.revisionNote.trim()}`, { color: C.muted, gap: 12 });
  summarySections(w, input.summary);
  const options = input.packages.length > 1;
  input.packages.forEach((pkg, index) => packageTable(w, pkg, options ? `OPTION ${String.fromCharCode(65 + index)}: WHAT IS INCLUDED` : 'WHAT IS INCLUDED'));
  return w.doc.toBuffer();
}
