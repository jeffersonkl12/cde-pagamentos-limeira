import { createServer } from 'node:net';
import type { Server } from 'node:net';
import { Readable } from 'node:stream';
import { scanWithClamd } from './clamd';

/** A clamd that follows the INSTREAM protocol and answers `reply` when the stream ends. */
function fakeClamd(
  reply: (content: Buffer) => string | null,
  received: Buffer[] = [],
): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const server = createServer((socket) => {
      let buffer = Buffer.alloc(0);
      let started = false;
      const content: Buffer[] = [];
      socket.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        if (!started) {
          const end = buffer.indexOf(0);
          if (end < 0) {
            return;
          }
          expect(buffer.subarray(0, end).toString()).toBe('zINSTREAM');
          buffer = buffer.subarray(end + 1);
          started = true;
        }
        while (buffer.length >= 4) {
          const length = buffer.readUInt32BE(0);
          if (length === 0) {
            received.push(Buffer.concat(content));
            const answer = reply(Buffer.concat(content));
            if (answer === null) {
              socket.destroy();
            } else {
              socket.end(`${answer}\0`);
            }
            return;
          }
          if (buffer.length < 4 + length) {
            return;
          }
          content.push(buffer.subarray(4, 4 + length));
          buffer = buffer.subarray(4 + length);
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        port:
          typeof address === 'object' && address !== null ? address.port : 0,
      });
    });
  });
}

describe('scanWithClamd', () => {
  let server: Server | undefined;

  afterEach(() => {
    server?.close();
    server = undefined;
  });

  it('streams the content in length-prefixed chunks and reads a clean verdict', async () => {
    const received: Buffer[] = [];
    const fake = await fakeClamd(() => 'stream: OK', received);
    server = fake.server;
    const parts = [Buffer.from('first part, '), Buffer.from('second part')];

    const verdict = await scanWithClamd(Readable.from(parts), {
      host: '127.0.0.1',
      port: fake.port,
    });

    expect(verdict).toEqual({ kind: 'clean' });
    expect(received[0]?.toString()).toBe('first part, second part');
  });

  it('reports the signature of an infected file', async () => {
    const fake = await fakeClamd(() => 'stream: Eicar-Test-Signature FOUND');
    server = fake.server;

    const verdict = await scanWithClamd(Readable.from([Buffer.from('x')]), {
      host: '127.0.0.1',
      port: fake.port,
    });

    expect(verdict).toEqual({
      kind: 'infected',
      signature: 'Eicar-Test-Signature',
    });
  });

  it('rejects, rather than call a file clean, when clamd answers an error or says nothing', async () => {
    const failing = await fakeClamd(
      () => 'INSTREAM size limit exceeded. ERROR',
    );
    server = failing.server;
    await expect(
      scanWithClamd(Readable.from([Buffer.from('x')]), {
        host: '127.0.0.1',
        port: failing.port,
      }),
    ).rejects.toThrow(/clamd answered/);
    failing.server.close();

    const silent = await fakeClamd(() => null);
    server = silent.server;
    await expect(
      scanWithClamd(Readable.from([Buffer.from('x')]), {
        host: '127.0.0.1',
        port: silent.port,
      }),
    ).rejects.toThrow();
  });

  it('rejects when clamd is not there', async () => {
    const fake = await fakeClamd(() => 'stream: OK');
    const port = fake.port;
    fake.server.close();

    await expect(
      scanWithClamd(Readable.from([Buffer.from('x')]), {
        host: '127.0.0.1',
        port,
      }),
    ).rejects.toThrow();
  });
});
