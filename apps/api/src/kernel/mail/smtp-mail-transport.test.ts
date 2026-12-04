import { createServer, type AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { createSmtpSender, SmtpMailTransport, type SmtpSender } from './smtp-mail-transport';

const message = {
  idempotencyKey: 'not_123',
  to: 'ana@example.test',
  subject: 'Reset your P.R.I.S.M password',
  text: 'Open the link.',
  html: '<p>Open the link.</p>',
};

function transport(sendMail: SmtpSender['sendMail']) {
  return new SmtpMailTransport({ from: 'P.R.I.S.M <no-reply@example.test>' }, { sendMail });
}

describe('SmtpMailTransport', () => {
  it('sends the rendered message from the sender with a Message-ID that is stable for the idempotency key', async () => {
    const sendMail = vi.fn<SmtpSender['sendMail']>(async (options) => ({ messageId: String(options.messageId) }));

    const first = await transport(sendMail).send(message);
    const retry = await transport(sendMail).send(message);
    const other = await transport(sendMail).send({ ...message, idempotencyKey: 'not_456' });

    expect(first).toEqual({ status: 'accepted', receipt: expect.stringMatching(/^<[0-9a-f]{32}@example\.test>$/) });
    expect(retry).toEqual(first);
    expect(other).not.toEqual(first);
    expect(sendMail.mock.calls[0]?.[0]).toMatchObject({
      from: 'P.R.I.S.M <no-reply@example.test>',
      to: 'ana@example.test',
      subject: 'Reset your P.R.I.S.M password',
      text: 'Open the link.',
      html: '<p>Open the link.</p>',
    });
  });

  it.each([
    ['a permanent 5xx rejection', Object.assign(new Error('550 mailbox unavailable'), { responseCode: 550 }), 'permanent_failure'],
    ['a temporary 4xx rejection', Object.assign(new Error('451 try again later'), { responseCode: 451 }), 'retryable_failure'],
    ['a connection failure', Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNECTION' }), 'retryable_failure'],
  ] as const)('reports %s as %s', async (_caseName, error, status) => {
    await expect(transport(async () => { throw error; }).send(message)).resolves.toEqual({ status });
  });

  it('accepts a message through a real SMTP conversation and reports a rejected recipient as permanent', async () => {
    const server = createServer((socket) => {
      const reply = (line: string) => socket.write(`${line}\r\n`);
      reply('220 test ESMTP');
      let inData = false;
      socket.on('data', (chunk) => {
        for (const line of chunk.toString().split('\r\n').filter(Boolean)) {
          if (inData) {
            if (line === '.') { inData = false; reply('250 queued'); }
            continue;
          }
          const command = line.slice(0, 4).toUpperCase();
          if (command === 'EHLO' || command === 'HELO') reply('250 test');
          else if (command === 'RCPT') reply(line.includes('ghost@') ? '550 no such user' : '250 ok');
          else if (command === 'DATA') { inData = true; reply('354 go'); }
          else if (command === 'QUIT') socket.end('221 bye\r\n');
          else reply('250 ok');
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const smtp = new SmtpMailTransport({ from: 'P.R.I.S.M <no-reply@example.test>' }, createSmtpSender(`smtp://127.0.0.1:${port}`));
    try {
      await expect(smtp.send(message)).resolves.toMatchObject({ status: 'accepted' });
      await expect(smtp.send({ ...message, to: 'ghost@example.test' })).resolves.toEqual({ status: 'permanent_failure' });
    } finally {
      server.close();
    }
  });
});
