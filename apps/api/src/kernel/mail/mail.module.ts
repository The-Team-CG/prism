import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PRISM_PORTAL_URLS, PortalUrlsModule, type PrismPortalUrls } from '../shared/portal-urls';
import { MAIL_TRANSPORT, type MailProvider, type MailTransport } from './mail-transport.port';
import { BrandedMailTransport } from './branded-mail-transport';
import { LogMailTransport } from './log-mail-transport';
import { ResendMailTransport } from './resend-mail-transport';
import { MailpitMailTransport } from './mailpit-mail-transport';
import { createSmtpSender, SmtpMailTransport } from './smtp-mail-transport';
import { type MailTransportConfig, resolveMailTransportConfig } from './mail-config';

export const MAIL_LOGO_PATH = '/email/prism-mark.png';

function createMailProvider(config: MailTransportConfig): MailProvider {
  if (config.kind === 'resend') return new ResendMailTransport({ apiKey: config.apiKey, from: config.from });
  if (config.kind === 'smtp') return new SmtpMailTransport({ from: config.from }, createSmtpSender(config.url));
  if (config.kind === 'mailpit') return new MailpitMailTransport(config.url);
  return new LogMailTransport();
}

@Module({
  imports: [ConfigModule, PortalUrlsModule],
  providers: [
    {
      provide: MAIL_TRANSPORT,
      inject: [ConfigService, PRISM_PORTAL_URLS],
      useFactory: (config: ConfigService, portals: PrismPortalUrls): MailTransport => new BrandedMailTransport(
        createMailProvider(resolveMailTransportConfig((name) => config.get<string>(name))),
        { logoUrl: `${portals.client}${MAIL_LOGO_PATH}` },
      ),
    },
  ],
  exports: [MAIL_TRANSPORT],
})
export class MailModule {}
