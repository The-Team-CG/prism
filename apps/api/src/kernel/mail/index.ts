export { MAIL_TRANSPORT, type MailBlock, type MailContent, type MailMessage, type MailSendResult, type MailTransport } from './mail-transport.port';
export { mailBlocksFromText } from './mail-layout';
export { MailModule } from './mail.module';
export { MAIL_FROM_ENV, MAIL_TRANSPORT_ENV, RESEND_API_KEY_ENV, SMTP_URL_ENV, mailTransportProblems, resolveMailTransportConfig, type EnvReader, type EnvProblem } from './mail-config';
