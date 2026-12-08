import type { PrismConformeExecution } from '@prism/types';
import { describe, expect, it } from 'vitest';
import { renderConformePdf } from './conforme-pdf';

const quotation = (option: 'A' | 'B' | null, companyName = 'HIMAP'): PrismConformeExecution['document'] => ({
  kind: 'quotation', number: 'CF-2026-0042', version: 1, issuedOn: '2026-12-08',
  client: { companyName, contactName: 'Anthony Torres', email: 'anthony@himap.test' },
  event: { name: 'HIMAP Year End Party', date: '2026-12-12', venue: 'Manila Hotel', description: 'Year end party for 300 guests' },
  proposal: { versionNumber: 2, option },
  scope: [{ letter: 'A', category: 'Lights and Sound', items: ['LED wall'], amount: 250_000 }],
  notes: [], paymentTerms: [], subtotal: 250_000, vatRate: 0, vatAmount: 0, total: 250_000, payTo: [],
});

const render = (document: PrismConformeExecution['document']) =>
  renderConformePdf({ document, documentSha256: 'abc123', templateVersion: 1, signatures: [] }).toString('latin1');

describe('renderConformePdf', () => {
  it('names the approved option on the event line, addresses the company contact and keeps both signature blocks', () => {
    const pdf = render(quotation('A'));
    for (const text of ['HIMAP', 'Attention: Anthony Torres', 'Event: HIMAP YEAR END PARTY on December 12, 2026 \\267 Option A', 'Approved by:', 'CONFORME']) {
      expect(pdf).toContain(`(${text}) Tj`);
    }
    expect(pdf).not.toContain('Year end party for 300 guests');
    expect(pdf.match(/\/Im1 Do/g)).toHaveLength(2);
  });

  it('writes to a person directly and leaves the option out when the proposal had one package', () => {
    const pdf = render(quotation(null, ''));
    expect(pdf).toContain('(Anthony Torres) Tj');
    expect(pdf).not.toContain('Attention:');
    expect(pdf).toContain('(Event: HIMAP YEAR END PARTY on December 12, 2026) Tj');
  });
});
