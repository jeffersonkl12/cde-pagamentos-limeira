import * as yauzl from 'yauzl';
import { ZipFile } from 'yazl';

/** Limits that keep a hostile `.bcfzip` from exhausting memory (spec SEG-08). */
export const BCF_LIMITS = {
  /** Size of the file itself; it is read whole, because a zip needs random access. */
  fileBytes: 50 * 1024 * 1024,
  entries: 5000,
  /** Largest XML entry once expanded. */
  entryBytes: 2 * 1024 * 1024,
  /** All the XML of the file once expanded. */
  totalBytes: 64 * 1024 * 1024,
} as const;

export type BcfZipError =
  'not_a_zip' | 'too_many_entries' | 'entry_too_large' | 'too_large';

export class BcfZipFailure extends Error {
  constructor(readonly reason: BcfZipError) {
    super(reason);
  }
}

const BYTE_ORDER_MARK = 0xfeff;
const TEXT_ENTRY = /\.(bcf|bcfv)$|^bcf\.version$/i;

function readEntry(zip: yauzl.ZipFile, entry: yauzl.Entry): Promise<string> {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error !== null) {
        reject(new BcfZipFailure('not_a_zip'));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      stream.on('data', (chunk: Buffer) => {
        size += chunk.length;
        // The declared size can lie; the real count is what is enforced.
        if (size > BCF_LIMITS.entryBytes) {
          stream.destroy();
          reject(new BcfZipFailure('entry_too_large'));
          return;
        }
        chunks.push(chunk);
      });
      stream.on('error', () => reject(new BcfZipFailure('not_a_zip')));
      stream.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text.charCodeAt(0) === BYTE_ORDER_MARK ? text.slice(1) : text);
      });
    });
  });
}

/**
 * The text entries of a BCF zip (`bcf.version`, `markup.bcf`, `*.bcfv`), by
 * path. Snapshots and anything else are skipped without being expanded.
 */
export function readBcfZip(content: Buffer): Promise<Map<string, string>> {
  return new Promise((resolve, reject) => {
    if (content.length > BCF_LIMITS.fileBytes) {
      reject(new BcfZipFailure('too_large'));
      return;
    }
    yauzl.fromBuffer(
      content,
      { lazyEntries: true, validateEntrySizes: true },
      (error, zip) => {
        if (error !== null) {
          reject(new BcfZipFailure('not_a_zip'));
          return;
        }
        const files = new Map<string, string>();
        let count = 0;
        let total = 0;
        const fail = (reason: BcfZipError): void => {
          zip.close();
          reject(new BcfZipFailure(reason));
        };
        zip.on('error', () => fail('not_a_zip'));
        zip.on('end', () => resolve(files));
        zip.on('entry', (entry: yauzl.Entry) => {
          count += 1;
          if (count > BCF_LIMITS.entries) {
            fail('too_many_entries');
            return;
          }
          if (
            entry.fileName.endsWith('/') ||
            !TEXT_ENTRY.test(entry.fileName)
          ) {
            zip.readEntry();
            return;
          }
          total += entry.uncompressedSize;
          if (
            entry.uncompressedSize > BCF_LIMITS.entryBytes ||
            total > BCF_LIMITS.totalBytes
          ) {
            fail('entry_too_large');
            return;
          }
          readEntry(zip, entry).then(
            (text) => {
              files.set(entry.fileName, text);
              zip.readEntry();
            },
            (reason: unknown) =>
              fail(
                reason instanceof BcfZipFailure ? reason.reason : 'not_a_zip',
              ),
          );
        });
        zip.readEntry();
      },
    );
  });
}

/** A zip made of text entries, kept whole in memory: the notes of one project are small. */
export function writeBcfZip(
  entries: readonly { readonly path: string; readonly text: string }[],
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const zip = new ZipFile();
    for (const entry of entries) {
      zip.addBuffer(Buffer.from(entry.text, 'utf8'), entry.path);
    }
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('error', reject);
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
    zip.end();
  });
}
