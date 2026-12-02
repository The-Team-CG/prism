export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');

export type MailBlock = string | { list: string[] };

export interface MailContent {
  preview?: string;
  context?: string;
  heading: string;
  body: MailBlock[];
  code?: string;
  action?: { label: string; url: string };
  footnote?: string;
}

export interface MailMessage {
  idempotencyKey: string;
  to: string;
  subject: string;
  content: MailContent;
}

export type MailSendResult =
  | { status: 'accepted'; receipt: string }
  | { status: 'retryable_failure' }
  | { status: 'permanent_failure' };

export interface MailTransport {
  send(message: MailMessage): Promise<MailSendResult>;
}

export interface RenderedMail {
  idempotencyKey: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailProvider {
  send(message: RenderedMail): Promise<MailSendResult>;
}
