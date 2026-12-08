import { describe, expect, it } from 'vitest';
import { pngImage } from './pdf-writer';
import { PmcmDocumentWriter } from './pmcm-letterhead';
import { PMCM_LOGO_PNG } from './pmcm-logo';

const RGBA_PIXEL_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('PMCM letterhead', () => {
  it('puts the real PMCM logo on every page as one embedded image', () => {
    const writer = new PmcmDocumentWriter('Conforme CF-1');
    writer.newPage();
    const pdf = writer.doc.toBuffer().toString('latin1');

    expect(pdf.match(/\/Subtype \/Image/g)).toHaveLength(1);
    expect(pdf).toContain(`/Width ${PMCM_LOGO_PNG.width} /Height ${PMCM_LOGO_PNG.height} /ColorSpace /DeviceRGB`);
    expect(pdf.match(/\/Resources << [^\n]*\/XObject << \/Im1 \d+ 0 R >>/g)).toHaveLength(2);
    expect(pdf.match(/\/Im1 Do/g)).toHaveLength(2);
    expect(pdf).not.toContain('(pmcm) Tj');
  });

  it('refuses a PNG it cannot embed as is', () => {
    expect(() => pngImage(RGBA_PIXEL_PNG)).toThrow('8-bit RGB PNG');
  });
});
