import { renderMail, type MailBrand } from './mail-layout';
import type { MailMessage, MailProvider, MailSendResult, MailTransport } from './mail-transport.port';

export class BrandedMailTransport implements MailTransport {
  constructor(private readonly provider: MailProvider, private readonly brand: MailBrand) {}

  send({ content, ...message }: MailMessage): Promise<MailSendResult> {
    return this.provider.send({ ...message, ...renderMail(content, this.brand) });
  }
}
