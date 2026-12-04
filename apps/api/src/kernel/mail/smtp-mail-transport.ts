import { createHash } from 'node:crypto';
import { createTransport, type SendMailOptions } from 'nodemailer';
import type { MailProvider, MailSendResult, RenderedMail } from './mail-transport.port';

const REQUEST_TIMEOUT_MS = 10_000;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export type SmtpSender = { sendMail(options: SendMailOptions): Promise<{ messageId: string }> };

export function createSmtpSender(url: string): SmtpSender {
  const parsed = new URL(url);
  return createTransport({
    url,
    requireTLS: parsed.protocol === 'smtp:' && !LOOPBACK_HOSTS.has(parsed.hostname),
    connectionTimeout: REQUEST_TIMEOUT_MS,
    greetingTimeout: REQUEST_TIMEOUT_MS,
    socketTimeout: REQUEST_TIMEOUT_MS,
  });
}

function senderDomain(from: string) {
  const address = /<([^<>]+)>/.exec(from)?.[1] ?? from;
  return address.slice(address.lastIndexOf('@') + 1).trim();
}

export class SmtpMailTransport implements MailProvider {
  private readonly messageIdDomain: string;

  constructor(private readonly options: { from: string }, private readonly sender: SmtpSender) {
    this.messageIdDomain = senderDomain(options.from);
  }

  async send(message: RenderedMail): Promise<MailSendResult> {
    const stableId = createHash('sha256').update(message.idempotencyKey).digest('hex').slice(0, 32);
    try {
      const info = await this.sender.sendMail({
        from: this.options.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        messageId: `<${stableId}@${this.messageIdDomain}>`,
      });
      return { status: 'accepted', receipt: info.messageId };
    } catch (error) {
      const responseCode = (error as { responseCode?: unknown }).responseCode;
      return typeof responseCode === 'number' && responseCode >= 500 && responseCode < 600
        ? { status: 'permanent_failure' }
        : { status: 'retryable_failure' };
    }
  }
}
