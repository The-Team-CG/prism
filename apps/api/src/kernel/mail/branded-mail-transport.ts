import { renderMail, type MailBrand } from './mail-layout';
import type { MailMessage, MailProvider, MailSendResult, MailTransport } from './mail-transport.port';

/** The only MailTransport: every email goes through the branded layout before it reaches a provider. */
export class BrandedMailTransport implements MailTransport {
  constructor(private readonly provider: MailProvider, private readonly brand: MailBrand) {}

  send({ content, ...message }: MailMessage): Promise<MailSendResult> {
    return this.provider.send({ ...message, ...renderMail(content, this.brand) });
  }
}
