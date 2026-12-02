import { describe, expect, it, vi } from 'vitest';
import { BrandedMailTransport } from './branded-mail-transport';
import { mailBlocksFromText, renderMail } from './mail-layout';
import type { MailProvider } from './mail-transport.port';

const brand = { logoUrl: 'https://client.example.test/email/prism-mark.png' };

describe('branded mail layout', () => {
  it('sends every message through the layout, with the brand mark, the button and a plain-text twin', async () => {
    const provider = { send: vi.fn<MailProvider['send']>(async () => ({ status: 'accepted' as const, receipt: 'r1' })) };
    await new BrandedMailTransport(provider, brand).send({
      idempotencyKey: 'k1',
      to: 'ana@example.test',
      subject: 'Reset your password',
      content: { heading: 'Reset your password', body: ['Choose a new one.'], action: { label: 'Choose a new password', url: 'https://client.example.test/reset?a=1&b=2' }, footnote: 'Expires in 15 minutes.' },
    });

    const [sent] = provider.send.mock.calls[0];
    expect(sent).toMatchObject({ idempotencyKey: 'k1', to: 'ana@example.test', subject: 'Reset your password' });
    expect(sent.html).toMatch(/<h1 style="[^"]*">Reset your password<\/h1>/);
    expect(sent.html).toContain(`src="${brand.logoUrl}"`);
    expect(sent.html).toContain('href="https://client.example.test/reset?a=1&amp;b=2"');
    expect(sent.text).toContain('Choose a new password: https://client.example.test/reset?a=1&b=2');
    expect(sent.text).toContain('Expires in 15 minutes.');
  });

  it('turns web addresses in sender text into links, without the full stop and without letting markup through', () => {
    const { html } = renderMail({ heading: 'Draft saved', body: ['Continue here: https://client.example.test/inquiry?draft=a&b=1. Thanks <b>!</b>'] }, brand);
    expect(html).toMatch(/Continue here: <a href="https:\/\/client\.example\.test\/inquiry\?draft=a&amp;b=1"[^>]*>https:\/\/client\.example\.test\/inquiry\?draft=a&amp;b=1<\/a>\. Thanks &lt;b&gt;!&lt;\/b&gt;/);
  });

  it('escapes every piece of sender text', () => {
    const { html } = renderMail({ heading: '<script>x</script>', body: ['<b>hi</b>', { list: ['<i>one</i>'] }], code: '<1>' }, brand);
    expect(html).not.toMatch(/<script>|<b>|<i>|<1>/i);
    expect(html).toContain('&lt;b&gt;hi&lt;/b&gt;');
  });

  it('keeps the lists of a plain-text notice, such as the end-of-day recap', () => {
    const blocks = mailBlocksFromText('12 updates across 2 events today.\n\nMost active events:\n- Gala: 8 updates\n- Expo: 4 updates\n\nOpen the inbox.');
    expect(blocks).toEqual(['12 updates across 2 events today.', 'Most active events:', { list: ['Gala: 8 updates', 'Expo: 4 updates'] }, 'Open the inbox.']);
    expect(renderMail({ heading: 'Recap', body: blocks }, brand).html).toMatch(/<ul[^>]*><li[^>]*>Gala: 8 updates<\/li><li[^>]*>Expo: 4 updates<\/li><\/ul>/);
  });
});
