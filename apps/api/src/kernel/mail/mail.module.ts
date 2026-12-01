import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PRISM_PORTAL_URLS, PortalUrlsModule, type PrismPortalUrls } from '../shared/portal-urls';
import { MAIL_TRANSPORT, type MailProvider, type MailTransport } from './mail-transport.port';
import { BrandedMailTransport } from './branded-mail-transport';
import { LogMailTransport } from './log-mail-transport';
import { ResendMailTransport } from './resend-mail-transport';
import { MailpitMailTransport } from './mailpit-mail-transport';
import { type MailTransportConfig, resolveMailTransportConfig } from './mail-config';

/** Served by the client portal from apps/client/public/email. */
export const MAIL_LOGO_PATH = '/email/prism-mark.png';

function createMailProvider(config: MailTransportConfig): MailProvider {
  if (config.kind === 'resend') return new ResendMailTransport({ apiKey: config.apiKey, from: config.from });
  if (config.kind === 'mailpit') return new MailpitMailTransport(config.url);
  return new LogMailTransport();
}

/** Resolves the one branded mail transport from validated configuration; a missing variable fails module creation. */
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
