export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');

/** A paragraph, or a bulleted list. Plain text only; the layout escapes and styles it. */
export type MailBlock = string | { list: string[] };

/** What an email says. Senders never write HTML: the branded layout renders every email from this. */
export interface MailContent {
  /** The line inbox lists show after the subject. Defaults to the first paragraph. */
  preview?: string;
  /** What the email is about, such as the event name, shown small above the heading. */
  context?: string;
  heading: string;
  body: MailBlock[];
  /** A one-time code, shown large under the body. */
  code?: string;
  /** The one button, linking into P.R.I.S.M. */
  action?: { label: string; url: string };
  /** Small print under the button, such as how long a link works. */
  footnote?: string;
}

export interface MailMessage {
  /** Stable per logical message; the provider uses it to collapse retries of the same send. */
  idempotencyKey: string;
  to: string;
  subject: string;
  content: MailContent;
}

export type MailSendResult =
  | { status: 'accepted'; receipt: string }
  | { status: 'retryable_failure' }
  | { status: 'permanent_failure' };

/** Sends one branded message. Adapters never log message bodies or provider credentials. */
export interface MailTransport {
  send(message: MailMessage): Promise<MailSendResult>;
}

/** A message after the layout rendered it: what a provider (Resend, Mailpit, the log) actually sends. */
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
