import type { Readable } from 'node:stream';

export interface StoredFile {
  readonly key: string;
  readonly size: number;
  readonly sha256: string;
}

export interface WriteOptions {
  /** Refuses (by throwing) a file that grows past this many bytes. */
  readonly maxBytes: number;
  /** Called once with the first bytes; throws to reject the content. Nothing is kept when it throws. */
  readonly checkHead: (head: Buffer) => void;
}

export interface ByteRange {
  /** First byte, inclusive. */
  readonly start: number;
  /** Last byte, inclusive. */
  readonly end: number;
}

export interface StoredKey {
  readonly key: string;
  readonly modifiedAt: Date;
}

/** A stored file as a path on the local disk, for tools that read by offset (the IFC converter). */
export interface LocalCopy {
  readonly path: string;
  /** Frees what `materialize` made; calling it for a path that is the stored file itself does nothing. */
  readonly release: () => Promise<void>;
}

/**
 * Where the bytes of the files live. Keys are opaque UUIDs made by the server,
 * never a name or path from the user (spec SEG-13). The contract is also the
 * injection token, so another store (S3, spec INF-13) is one new class.
 */
export abstract class FileStorage {
  /** Streams the content in, hashing and counting it, and makes it visible under a new key only when complete. */
  abstract write(source: Readable, options: WriteOptions): Promise<StoredFile>;

  abstract read(key: string, range?: ByteRange): Readable;

  /** The content as a local file. A store on local disk answers with the file itself; a remote one downloads it first. */
  abstract materialize(key: string): Promise<LocalCopy>;

  /** Removes the content; a key that is not there is not an error. */
  abstract remove(key: string): Promise<void>;

  abstract keys(): AsyncIterable<StoredKey>;
}
