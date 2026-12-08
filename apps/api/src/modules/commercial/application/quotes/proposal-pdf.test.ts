import { describe, expect, it } from 'vitest';
import { renderProposalPdf } from './proposal-pdf';

const pkg = (total: number) => ({
  total,
  categories: [
    { category: 'Lights and Sound', subtotal: total, items: [{ description: 'LED wall', quantity: 2 }] },
    { category: 'Photo booth', subtotal: 0, items: [{ description: 'Three hours', quantity: 1 }] },
  ],
});

describe('renderProposalPdf', () => {
  it('lays the proposal out on the PMCM letterhead with one priced table per option', () => {
    const pdf = renderProposalPdf({
      eventName: 'HIMAP Year End Party', versionNumber: 2, title: 'Winter wonderland', summary: 'A silver evening.', revisionNote: 'Plated dinner now.',
      packages: [pkg(1_250_000), pkg(1_000_000)], issuedAt: new Date('2026-12-08T03:00:00Z'),
    }).toString('latin1');

    expect(pdf).toContain('/Subtype /Image');
    for (const text of ['December 8, 2026', 'Proposal: HIMAP YEAR END PARTY', 'Changed in this version: Plated dinner now.', 'OPTION A: WHAT IS INCLUDED', 'OPTION B: WHAT IS INCLUDED', 'LED wall x 2', 'FREE', 'PHP 1,250,000.00', 'PHP 1,000,000.00']) {
      expect(pdf).toContain(`(${text}) Tj`);
    }
  });

  it('titles a single package without an option letter', () => {
    const pdf = renderProposalPdf({ eventName: 'Gala', versionNumber: 1, title: 'Gala', summary: '', revisionNote: '', packages: [pkg(500_000)], issuedAt: new Date('2026-12-08T03:00:00Z') }).toString('latin1');
    expect(pdf).toContain('(WHAT IS INCLUDED) Tj');
    expect(pdf).not.toContain('OPTION A');
  });
});
