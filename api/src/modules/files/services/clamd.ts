import { connect } from 'node:net';
import type { Readable } from 'node:stream';

export interface ClamdAddress {
  readonly host: string;
  readonly port: number;
}

export type ScanVerdict =
  | { readonly kind: 'clean' }
  | { readonly kind: 'infected'; readonly signature: string };

const COMMAND = 'zINSTREAM\0';
const LENGTH_BYTES = 4;
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;
const FOUND = /^stream: (.+) FOUND$/;

function lengthPrefix(length: number): Buffer {
  const prefix = Buffer.alloc(LENGTH_BYTES);
  prefix.writeUInt32BE(length);
  return prefix;
}

/**
 * Sends a stream to clamd with the INSTREAM command and returns its verdict
 * (clamd documentation, "Clam AntiVirus: Scanning"). Each chunk is preceded by
 * its length as 4 bytes in network order and the stream ends with a zero length.
 * A clamd error or a broken connection rejects: the file stays unscanned
 * (quarantined), never "clean" by accident.
 */
export function scanWithClamd(
  source: Readable,
  address: ClamdAddress,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ScanVerdict> {
  return new Promise<ScanVerdict>((resolve, reject) => {
    const socket = connect({ host: address.host, port: address.port });
    const reply: Buffer[] = [];
    let settled = false;
    const finish = (outcome: () => void): void => {
      if (!settled) {
        settled = true;
        outcome();
        socket.destroy();
        source.destroy();
      }
    };
    socket.setTimeout(timeoutMs, () =>
      finish(() => reject(new Error('clamd timed out'))),
    );
    socket.on('error', (error) => finish(() => reject(error)));
    socket.on('data', (chunk: Buffer) => reply.push(chunk));
    socket.on('end', () =>
      finish(() => {
        const text = Buffer.concat(reply)
          .toString('utf8')
          .replace(/\0+$/, '')
          .trim();
        const found = FOUND.exec(text);
        if (found?.[1] !== undefined) {
          resolve({ kind: 'infected', signature: found[1] });
        } else if (text === 'stream: OK') {
          resolve({ kind: 'clean' });
        } else {
          reject(
            new Error(`clamd answered: ${text === '' ? 'nothing' : text}`),
          );
        }
      }),
    );
    socket.on('connect', () => {
      socket.write(COMMAND);
      source.on('data', (chunk: Buffer) => {
        socket.write(lengthPrefix(chunk.length));
        if (!socket.write(chunk)) {
          source.pause();
          socket.once('drain', () => source.resume());
        }
      });
      source.on('end', () => socket.write(lengthPrefix(0)));
      source.on('error', (error) => finish(() => reject(error)));
    });
  });
}
