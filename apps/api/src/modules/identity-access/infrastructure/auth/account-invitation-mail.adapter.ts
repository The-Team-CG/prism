import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { MAIL_TRANSPORT, type MailContent, type MailTransport } from '@prism/kernel/mail';
import { ACCOUNT_INVITATION_TTL_MS, type AccountInvitationDeliveryPort, type AccountInvitationSource, type InvitableAccountRole } from '../../contracts/account-invitation.port';

const SUBJECT = 'Set up your P.R.I.S.M account';
const EXPIRY_DAYS = ACCOUNT_INVITATION_TTL_MS / 86_400_000;
const AUTHENTICATOR_NOTICE = 'When you first sign in, you will set up an authenticator app for two-factor sign-in.';

/**
 * An accepted inquiry's invitation is also the client's acceptance email (no separate one is sent), so it says the
 * inquiry was accepted and what comes next: the event briefing, which PMCM turns into the proposal.
 */
export function accountInvitationEmail({ name, role, source, activationUrl }: { name: string; role: InvitableAccountRole; source: AccountInvitationSource; activationUrl: string }): { subject: string; content: MailContent } {
  if (source === 'inquiry_acceptance') {
    return {
      subject: 'PMCM accepted your inquiry: open your P.R.I.S.M client portal',
      content: {
        heading: 'PMCM accepted your inquiry',
        body: [
          `Hello ${name},`,
          'Open your P.R.I.S.M client portal and confirm your account. Your next step there is the event briefing, which PMCM uses to prepare your proposal.',
        ],
        action: { label: 'Open my client portal', url: activationUrl },
        footnote: `The link works for ${EXPIRY_DAYS} days. After that, ask PMCM for a new one.`,
      },
    };
  }
  if (role === 'supplier') {
    return {
      subject: 'PMCM invited you to its supplier portal',
      content: {
        heading: `Hello ${name}, PMCM invited you to its supplier portal`,
        body: ['PMCM sends you quote requests in the P.R.I.S.M supplier portal. Your quotes, bookings, contracts and payments with PMCM are kept there too.', 'Set a password to open it.'],
        action: { label: 'Set up my supplier account', url: activationUrl },
        footnote: `The link works for ${EXPIRY_DAYS} days. After that, ask PMCM for a new invitation.`,
      },
    };
  }
  return {
    subject: SUBJECT,
    content: {
      heading: `Hello ${name}, welcome to P.R.I.S.M`,
      body: ['PMCM created your account.', ...(role === 'pmcm-admin' ? [AUTHENTICATOR_NOTICE] : [])],
      action: { label: 'Set your password', url: activationUrl },
      footnote: `Set a password within ${EXPIRY_DAYS} days. After that, ask PMCM for a new invitation.`,
    },
  };
}

/** Sends the activation link through the kernel mail transport. Failures carry no URL, recipient or provider detail. */
@Injectable()
export class AccountInvitationMailAdapter implements AccountInvitationDeliveryPort {
  constructor(@Inject(MAIL_TRANSPORT) private readonly transport: MailTransport) {}

  async deliver({ recipient, name, role, source, activationUrl }: { recipient: string; name: string; role: InvitableAccountRole; source: AccountInvitationSource; activationUrl: string }): Promise<void> {
    const result = await this.transport.send({
      idempotencyKey: randomUUID(),
      to: recipient,
      ...accountInvitationEmail({ name, role, source, activationUrl }),
    });
    if (result.status !== 'accepted') throw new Error('Account invitation email was not accepted by the mail provider');
  }
}
