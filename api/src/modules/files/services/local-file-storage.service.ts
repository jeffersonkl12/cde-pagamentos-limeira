import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, opendir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import type { Readable, TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AppConfig } from '@config';
import { SNIFF_BYTES } from '@domain';
import {
  ByteRange,
  FileStorage,
  LocalCopy,
  StoredFile,
  StoredKey,
  WriteOptions,
} from './file-storage';

const KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHARD_LENGTH = 2;
const TEMPORARY_DIRECTORY = 'tmp';

/** Counts, hashes and inspects the bytes on their way to the disk, and stops them as soon as a rule is broken. */
class Inspector extends Transform {
  private readonly hash = createHash('sha256');
  private head: Buffer[] = [];
  private headLength = 0;
  private checked = false;
  size = 0;

  constructor(private readonly options: WriteOptions) {
    super();
  }

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    done: TransformCallback,
  ): void {
    this.size += chunk.length;
    if (this.size > this.options.maxBytes) {
      done(new Error('file_too_large'));
      return;
    }
    this.hash.update(chunk);
    try {
      this.collectHead(chunk);
    } catch (error) {
      done(error instanceof Error ? error : new Error('rejected'));
      return;
    }
    done(null, chunk);
  }

  override _flush(done: TransformCallback): void {
    try {
      this.finishHead();
      done();
    } catch (error) {
      done(error instanceof Error ? error : new Error('rejected'));
    }
  }

  digest(): string {
    return this.hash.digest('hex');
  }

  private collectHead(chunk: Buffer): void {
    if (this.checked) {
      return;
    }
    this.head.push(chunk);
    this.headLength += chunk.length;
    if (this.headLength >= SNIFF_BYTES) {
      this.finishHead();
    }
  }

  private finishHead(): void {
    if (this.checked) {
      return;
    }
    this.checked = true;
    const head = Buffer.concat(this.head).subarray(0, SNIFF_BYTES);
    this.head = [];
    this.options.checkHead(head);
  }
}

/** Files on a local volume: `<dir>/ab/<uuid>`, written under `<dir>/tmp` and renamed when complete (spec RN-DOC-09). */
@Injectable()
export class LocalFileStorage extends FileStorage {
  constructor(private readonly config: AppConfig) {
    super();
  }

  async write(source: Readable, options: WriteOptions): Promise<StoredFile> {
    const key = randomUUID();
    const temporary = join(this.config.filesDir, TEMPORARY_DIRECTORY, key);
    await mkdir(join(this.config.filesDir, TEMPORARY_DIRECTORY), {
      recursive: true,
    });
    const inspector = new Inspector(options);
    try {
      await pipeline(
        source,
        inspector,
        createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
      );
      const target = this.pathOf(key);
      await mkdir(join(target, '..'), { recursive: true });
      await rename(temporary, target);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
    return { key, size: inspector.size, sha256: inspector.digest() };
  }

  read(key: string, range?: ByteRange): Readable {
    return createReadStream(
      this.pathOf(key),
      range === undefined ? undefined : { start: range.start, end: range.end },
    );
  }

  materialize(key: string): Promise<LocalCopy> {
    return Promise.resolve({
      path: this.pathOf(key),
      release: () => Promise.resolve(),
    });
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  async *keys(): AsyncIterable<StoredKey> {
    const root = this.config.filesDir;
    const shards = await opendir(root).catch(() => null);
    if (shards === null) {
      return;
    }
    for await (const shard of shards) {
      if (!shard.isDirectory() || shard.name === TEMPORARY_DIRECTORY) {
        continue;
      }
      for await (const entry of await opendir(join(root, shard.name))) {
        if (entry.isFile() && KEY_PATTERN.test(entry.name)) {
          const info = await stat(join(root, shard.name, entry.name));
          yield { key: entry.name, modifiedAt: info.mtime };
        }
      }
    }
  }

  /** The path of a key; a key that is not one of ours never reaches the disk (spec SEG-13). */
  private pathOf(key: string): string {
    if (!KEY_PATTERN.test(key)) {
      throw new Error('invalid storage key');
    }
    return join(this.config.filesDir, key.slice(0, SHARD_LENGTH), key);
  }
}
