import { renderTextPdf, wrapPdfText } from '@prism/kernel/shared';
import type { PrismProposalPackage } from '@prism/types';

const PAGE_LINES = 44;

function formatPhp(amount: number) {
  return `PHP ${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 }).format(amount)}`;
}

function packageLines(heading: string | null, pkg: PrismProposalPackage) {
  return [
    ...(heading ? [heading] : []),
    ...pkg.categories.flatMap((category) => [
      `${category.category}: ${formatPhp(category.subtotal)}`,
      ...category.items.flatMap((item) => wrapPdfText(`  - ${item.description}${item.quantity === 1 ? '' : ` x ${item.quantity}`}`)),
    ]),
    `Total: ${formatPhp(pkg.total)}`,
    '',
  ];
}

/**
 * The client copy of an issued proposal: title, text, then each package by category with subtotals and the total.
 * Item prices never reach this file, the same as the client portal.
 */
export function renderProposalPdf(input: { eventName: string; versionNumber: number; title: string; summary: string; revisionNote: string; packages: PrismProposalPackage[]; issuedAt: Date }) {
  const twoPackages = input.packages.length > 1;
  const lines = [
    'P.R.I.S.M PROPOSAL',
    ...wrapPdfText(`${input.eventName} - version ${input.versionNumber}`),
    `Issued ${input.issuedAt.toISOString().slice(0, 10)}`,
    '',
    ...wrapPdfText(input.title),
    '',
    ...(input.revisionNote.trim() ? [...wrapPdfText(`Changed in this version: ${input.revisionNote}`), ''] : []),
    ...(input.summary.trim() ? [...input.summary.split('\n').flatMap((line) => (line.trim() ? wrapPdfText(line) : [''])), ''] : []),
    'WHAT IS INCLUDED',
    ...input.packages.flatMap((pkg, index) => packageLines(twoPackages ? `Option ${index === 0 ? 'A' : 'B'}` : null, pkg)),
  ];
  return renderTextPdf(lines, PAGE_LINES);
}
