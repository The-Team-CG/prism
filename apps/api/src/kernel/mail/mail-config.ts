export const MAIL_TRANSPORT_ENV = 'PRISM_MAIL_TRANSPORT';
export const RESEND_API_KEY_ENV = 'RESEND_API_KEY';
export const MAIL_FROM_ENV = 'PRISM_MAIL_FROM';
export const MAILPIT_URL_ENV = 'PRISM_MAILPIT_URL';
export const SMTP_URL_ENV = 'PRISM_SMTP_URL';

export type EnvReader = (name: string) => string | undefined;
export interface EnvProblem {
  name: string;
  message: string;
}

export type MailTransportConfig =
  | { kind: 'resend'; apiKey: string; from: string }
  | { kind: 'smtp'; url: string; from: string }
  | { kind: 'mailpit'; url: string }
  | { kind: 'log' };

const SENDER_PATTERN = /^(?:.+<[^<>\s@]+@[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+)$/;

const TRANSPORT_PROBLEMS: Record<MailTransportConfig['kind'], (read: EnvReader) => EnvProblem[]> = {
  resend: (read) => [
    ...(read(RESEND_API_KEY_ENV)?.trim() ? [] : [{ name: RESEND_API_KEY_ENV, message: 'is required when PRISM_MAIL_TRANSPORT=resend' }]),
    ...senderProblems(read, 'resend'),
  ],
  smtp: (read) => [...smtpProblems(read), ...senderProblems(read, 'smtp')],
  mailpit: (read) => mailpitProblems(read),
  log: (read) => (read('NODE_ENV')?.trim() === 'production'
    ? [{ name: MAIL_TRANSPORT_ENV, message: 'log writes mail to the API log and cannot run with NODE_ENV=production' }]
    : []),
};

function isTransportKind(value: string): value is MailTransportConfig['kind'] {
  return Object.prototype.hasOwnProperty.call(TRANSPORT_PROBLEMS, value);
}

export function mailTransportProblems(read: EnvReader): EnvProblem[] {
  const transport = read(MAIL_TRANSPORT_ENV)?.trim() ?? '';
  if (!isTransportKind(transport)) {
    const received = transport ? `; received "${transport}"` : '';
    return [{ name: MAIL_TRANSPORT_ENV, message: `is required and must be resend, smtp, log or mailpit${received}` }];
  }
  return TRANSPORT_PROBLEMS[transport](read);
}

function senderProblems(read: EnvReader, transport: 'resend' | 'smtp'): EnvProblem[] {
  return SENDER_PATTERN.test(read(MAIL_FROM_ENV)?.trim() ?? '') ? [] : [{
    name: MAIL_FROM_ENV,
    message: `is required when PRISM_MAIL_TRANSPORT=${transport} and must be an address such as P.R.I.S.M <no-reply@yourdomain>`,
  }];
}

export function resolveMailTransportConfig(read: EnvReader): MailTransportConfig {
  const problems = mailTransportProblems(read);
  if (problems.length > 0) {
    throw new Error(problems.map((problem) => `${problem.name} ${problem.message}`).join('; '));
  }
  if (read(MAIL_TRANSPORT_ENV)?.trim() === 'log') return { kind: 'log' };
  if (read(MAIL_TRANSPORT_ENV)?.trim() === 'mailpit') return { kind: 'mailpit', url: new URL(read(MAILPIT_URL_ENV)!.trim()).origin };
  if (read(MAIL_TRANSPORT_ENV)?.trim() === 'smtp') return { kind: 'smtp', url: read(SMTP_URL_ENV)!.trim(), from: read(MAIL_FROM_ENV)!.trim() };
  return {
    kind: 'resend',
    apiKey: read(RESEND_API_KEY_ENV)!.trim(),
    from: read(MAIL_FROM_ENV)!.trim(),
  };
}

function smtpProblems(read: EnvReader): EnvProblem[] {
  try {
    const url = new URL(read(SMTP_URL_ENV)?.trim() ?? '');
    if ((url.protocol === 'smtp:' || url.protocol === 'smtps:') && url.hostname && (url.pathname === '' || url.pathname === '/') && !url.hash) return [];
  } catch { }
  return [{ name: SMTP_URL_ENV, message: 'is required when PRISM_MAIL_TRANSPORT=smtp and must be an smtp:// or smtps:// server URL, such as smtps://user:password@smtp.example.com:465' }];
}

function mailpitProblems(read: EnvReader): EnvProblem[] {
  if (read('NODE_ENV')?.trim() === 'production') return [{ name: MAIL_TRANSPORT_ENV, message: 'mailpit captures test mail and cannot run with NODE_ENV=production' }];
  try {
    const url = new URL(read(MAILPIT_URL_ENV)?.trim() ?? '');
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'].includes(url.hostname)
      && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) return [];
  } catch { }
  return [{ name: MAILPIT_URL_ENV, message: 'must be a local HTTP origin (loopback or host.docker.internal) without credentials, path or query' }];
}
