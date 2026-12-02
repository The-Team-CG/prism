import { Logger } from '@nestjs/common';
import type { MailProvider, MailSendResult, RenderedMail } from './mail-transport.port';

export class LogMailTransport implements MailProvider {
  private readonly logger = new Logger('LogMailTransport');

  async send(message: RenderedMail): Promise<MailSendResult> {
    this.logger.log(`Mail to ${message.to} (key ${message.idempotencyKey})\nSubject: ${message.subject}\n\n${message.text}`);
    return { status: 'accepted', receipt: `log:${message.idempotencyKey}` };
  }
}
