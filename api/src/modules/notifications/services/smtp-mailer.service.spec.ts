import { createServer } from 'node:net';
import type { Server, Socket } from 'node:net';
import { Test } from '@nestjs/testing';
import { AppConfig } from '@config';
import { SmtpMailer } from './smtp-mailer.service';

/** A minimal SMTP server that accepts one message and keeps what it received. */
function fakeSmtp(): { server: Server; received: string[] } {
  const received: string[] = [];
  const server = createServer((socket: Socket) => {
    let data = false;
    let buffer = '';
    socket.write('220 fake ESMTP\r\n');
    socket.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      if (data) {
        if (buffer.endsWith('\r\n.\r\n')) {
          received.push(buffer);
          buffer = '';
          data = false;
          socket.write('250 queued\r\n');
        }
        return;
      }
      for (const line of buffer.split('\r\n').filter((item) => item !== '')) {
        const command = line.toUpperCase();
        if (command.startsWith('EHLO') || command.startsWith('HELO')) {
          socket.write('250 fake\r\n');
        } else if (command === 'DATA') {
          data = true;
          socket.write('354 go ahead\r\n');
        } else if (command === 'QUIT') {
          socket.write('221 bye\r\n');
          socket.end();
        } else {
          socket.write('250 ok\r\n');
        }
      }
      if (!data) {
        buffer = '';
      }
    });
  });
  return { server, received };
}

describe('SmtpMailer', () => {
  it('is disabled without a mail server', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [SmtpMailer, { provide: AppConfig, useValue: { smtp: null } }],
    }).compile();
    const mailer = moduleRef.get(SmtpMailer);

    expect(mailer.enabled).toBe(false);
    await expect(
      mailer.send({ to: 'a@example.test', subject: 's', text: 't', html: 'h' }),
    ).rejects.toThrow('No SMTP server');
  });

  it('hands the message to the configured server', async () => {
    const { server, received } = fakeSmtp();
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address();
    const port =
      typeof address === 'object' && address !== null ? address.port : 0;
    const moduleRef = await Test.createTestingModule({
      providers: [
        SmtpMailer,
        {
          provide: AppConfig,
          useValue: {
            smtp: {
              host: '127.0.0.1',
              port,
              secure: false,
              user: null,
              password: null,
            },
            mailFrom: 'cde@example.test',
          },
        },
      ],
    }).compile();
    const mailer = moduleRef.get(SmtpMailer);

    await mailer.send({
      to: 'ana@example.test',
      subject: 'Olá',
      text: 'texto',
      html: '<p>texto</p>',
    });
    await new Promise<void>((resolve) => server.close(() => resolve()));

    expect(mailer.enabled).toBe(true);
    expect(received).toHaveLength(1);
    expect(received[0]).toContain('To: ana@example.test');
    expect(received[0]).toContain('From: cde@example.test');
  });
});
