import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import { RULES } from '@domain';
import { FileStorage } from './file-storage';

const MS_PER_HOUR = 60 * 60 * 1000;
/** A physical file younger than this may still be between "written" and "row inserted". */
const STRAY_GRACE_HOURS = 1;
const DEFAULT_SAMPLE = 50;

export interface OrphanReport {
  /** Pending uploads older than the limit: row and physical file removed. */
  readonly pending: number;
  /** Physical files with no row at all (a crash between the write and the insert). */
  readonly stray: number;
}

export interface IntegrityReport {
  readonly checked: number;
  /** Ids of the files whose content no longer matches the stored SHA-256, or that are missing. */
  readonly divergent: readonly string[];
}

interface PendingRow {
  id: string;
  storage_key: string;
}

/**
 * Jobs of the file store: collect uploads that were never linked (spec RN-DOC-09)
 * and re-check the SHA-256 of a sample (RN-DOC-10). The scheduler arrives in
 * phase 6; until then the CLIs in `src/cli` run them.
 */
@Injectable()
export class FileMaintenanceService {
  private readonly logger = new Logger(FileMaintenanceService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storage: FileStorage,
  ) {}

  async collectOrphans(now: Date = new Date()): Promise<OrphanReport> {
    const limit = new Date(
      now.getTime() - RULES.pendingFileHours * MS_PER_HOUR,
    );
    const pending: PendingRow[] = await this.dataSource.query(
      `SELECT id, storage_key FROM files WHERE status IN ('pending', 'orphan') AND uploaded_at < $1`,
      [limit],
    );
    for (const file of pending) {
      await this.storage.remove(file.storage_key);
      await this.dataSource.query(
        `DELETE FROM files WHERE id = $1 AND status <> 'linked'`,
        [file.id],
      );
    }
    const stray = await this.removeStray(now);
    if (pending.length + stray > 0) {
      this.logger.log(
        `Collected ${pending.length} pending and ${stray} stray files`,
      );
    }
    return { pending: pending.length, stray };
  }

  async verifyIntegrity(
    sample: number = DEFAULT_SAMPLE,
  ): Promise<IntegrityReport> {
    const rows: { id: string; storage_key: string; sha256: string }[] =
      await this.dataSource.query(
        `SELECT id, storage_key, sha256 FROM files WHERE status = 'linked' ORDER BY random() LIMIT $1`,
        [sample],
      );
    const divergent: string[] = [];
    for (const file of rows) {
      const actual = await this.hashOf(file.storage_key);
      if (actual !== file.sha256) {
        divergent.push(file.id);
        this.logger.error(`File ${file.id} does not match its SHA-256`);
      }
    }
    return { checked: rows.length, divergent };
  }

  private async hashOf(key: string): Promise<string | null> {
    const hash = createHash('sha256');
    try {
      for await (const chunk of this.storage.read(key)) {
        if (typeof chunk === 'string') {
          hash.update(chunk);
        } else if (chunk instanceof Uint8Array) {
          hash.update(chunk);
        }
      }
    } catch {
      return null;
    }
    return hash.digest('hex');
  }

  private async removeStray(now: Date): Promise<number> {
    const known: { storage_key: string }[] = await this.dataSource.query(
      `SELECT storage_key FROM files
       UNION SELECT frag_key FROM model_conversions WHERE frag_key IS NOT NULL`,
    );
    const keys = new Set(known.map((row) => row.storage_key));
    const limit = now.getTime() - STRAY_GRACE_HOURS * MS_PER_HOUR;
    let removed = 0;
    for await (const stored of this.storage.keys()) {
      if (!keys.has(stored.key) && stored.modifiedAt.getTime() < limit) {
        await this.storage.remove(stored.key);
        removed += 1;
      }
    }
    return removed;
  }
}
