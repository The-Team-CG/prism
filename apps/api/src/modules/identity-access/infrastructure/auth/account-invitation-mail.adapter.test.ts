import { describe, expect, it, vi } from 'vitest';
import type { MailTransport } from '@prism/kernel/mail';
import { AccountInvitationMailAdapter } from './account-invitation-mail.adapter';

const activationUrl = 'https://client.example.test/activate?token=abc_DEF-123';
const AUTHENTICATOR_NOTICE = 'authenticator app';

describe('AccountInvitationMailAdapter', () => {
  it('sends a staff invite with the 7-day copy, and mentions the authenticator set-up only for PMCM admins', async () => {
    const transport = { send: vi.fn<MailTransport['send']>(async () => ({ status: 'accepted' as const, receipt: 'email_1' })) };
    const adapter = new AccountInvitationMailAdapter(transport);

    await adapter.deliver({ recipient: 'ana@example.test', name: 'Ana Reyes', role: 'coordinator', source: 'admin', activationUrl });
    await adapter.deliver({ recipient: 'maxine@pmcm.test', name: 'Maxine', role: 'pmcm-admin', source: 'admin', activationUrl });

    const [coordinator, admin] = transport.send.mock.calls.map(([message]) => message);
    expect(coordinator).toMatchObject({ to: 'ana@example.test', subject: 'Set up your P.R.I.S.M account' });
    expect(coordinator.content.body).toContain('PMCM created your account.');
    expect(coordinator.content.footnote).toContain('Set a password within 7 days.');
    expect(coordinator.content.action).toEqual({ label: 'Set your password', url: activationUrl });
    expect(coordinator.content.body.join(' ')).not.toContain(AUTHENTICATOR_NOTICE);
    expect(admin.content.body.join(' ')).toContain(AUTHENTICATOR_NOTICE);
  });

  it('is the accepted client\'s one email: the acceptance, the portal link and the briefing as the next step', async () => {
    const transport = { send: vi.fn<MailTransport['send']>(async () => ({ status: 'accepted' as const, receipt: 'email_2' })) };
    const adapter = new AccountInvitationMailAdapter(transport);

    await adapter.deliver({ recipient: 'ana@example.test', name: 'Ana Reyes', role: 'client', source: 'inquiry_acceptance', activationUrl });

    const [sent] = transport.send.mock.calls.map(([message]) => message);
    expect(sent.subject).toBe('PMCM accepted your inquiry: open your P.R.I.S.M client portal');
    expect(sent.content).toMatchObject({ heading: 'PMCM accepted your inquiry', action: { label: 'Open my client portal', url: activationUrl } });
    expect(sent.content.body.join(' ')).toContain('event briefing');
    expect(sent.content.body.join(' ')).not.toContain('conforme');
    expect(sent.content.footnote).toContain('7 days');
  });

  it('tells a supplier the portal is where PMCM sends quote requests, however they were invited', async () => {
    const transport = { send: vi.fn<MailTransport['send']>(async () => ({ status: 'accepted' as const, receipt: 'email_3' })) };
    const adapter = new AccountInvitationMailAdapter(transport);

    await adapter.deliver({ recipient: 'ops@sonic.test', name: 'Sonic Line', role: 'supplier', source: 'supplier_directory', activationUrl });
    await adapter.deliver({ recipient: 'ops@bloom.test', name: 'Bloom', role: 'supplier', source: 'supplier_application', activationUrl });

    for (const [sent] of transport.send.mock.calls) {
      expect(sent.subject).toBe('PMCM invited you to its supplier portal');
      expect(sent.content.body.join(' ')).toContain('quote requests');
      expect(sent.content.action).toEqual({ label: 'Set up my supplier account', url: activationUrl });
    }
  });

  it('rejects when the provider does not accept the message, without the link in the error', async () => {
    const transport = { send: vi.fn<MailTransport['send']>(async () => ({ status: 'permanent_failure' as const })) };
    const adapter = new AccountInvitationMailAdapter(transport);

    const error = await adapter.deliver({ recipient: 'ana@example.test', name: 'Ana', role: 'client', source: 'inquiry_acceptance', activationUrl }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain('token=');
  });
});
