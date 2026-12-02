import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { MAIL_TRANSPORT, type MailContent, type MailTransport } from '@prism/kernel/mail';
import { PASSWORD_RESET_TTL_MS, type PasswordResetDeliveryPort } from '../../contracts/password-reset-delivery.port';

const SUBJECT = 'Reset your P.R.I.S.M password';
const EXPIRY_MINUTES = PASSWORD_RESET_TTL_MS / 60_000;

export function passwordResetEmail(resetUrl: string): { subject: string; content: MailContent } {
  return {
    subject: SUBJECT,
    content: {
      heading: 'Reset your password',
      body: ['Someone asked to reset the password for your P.R.I.S.M account. Choose a new one with the button below.'],
      action: { label: 'Choose a new password', url: resetUrl },
      footnote: `This link expires in ${EXPIRY_MINUTES} minutes. If you didn't ask for this, ignore this email.`,
    },
  };
}

/** Sends the reset link through the kernel mail transport. Failures carry no URL, recipient or provider detail. */
@Injectable()
export class PasswordResetMailAdapter implements PasswordResetDeliveryPort {
  constructor(@Inject(MAIL_TRANSPORT) private readonly transport: MailTransport) {}

  async deliver({ recipient, resetUrl }: { recipient: string; resetUrl: string }): Promise<void> {
    const result = await this.transport.send({
      idempotencyKey: randomUUID(),
      to: recipient,
      ...passwordResetEmail(resetUrl),
    });
    if (result.status !== 'accepted') throw new Error('Password reset email was not accepted by the mail provider');
  }
}
