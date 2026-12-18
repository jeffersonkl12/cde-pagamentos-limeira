import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { retryDelaySeconds } from '@domain';

/** A model is tried this many times; a conversion that crashes the process also counts. */
export const CONVERSION_MAX_ATTEMPTS = 3;
/** A run older than this is taken for dead (its process was killed) and is tried again. */
const STALE_RUN_MINUTES = 120;
const MAX_ERROR_LENGTH = 500;

export interface ClaimedConversion {
  readonly fileId: string;
  readonly attempts: number;
  readonly storageKey: string;
  readonly name: string;
}

interface ClaimedRow {
  file_id: string;
  attempts: number;
  storage_key: string;
  name: string;
}

/**
 * The queue of IFC to `.frag` conversions, kept in the database so it survives
 * restarts and is shared by any number of converters (spec phase 7). A row is
 * created when the IFC is linked to a revision, in the same transaction.
 */
@Injectable()
export class ConversionQueue {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async enqueue(manager: EntityManager, fileId: string): Promise<void> {
    await manager.query(
      `INSERT INTO model_conversions (file_id) VALUES ($1) ON CONFLICT DO NOTHING`,
      [fileId],
    );
  }

  /**
   * Takes the oldest model that is ready: waiting or abandoned by a dead
   * process, with no virus and no scan still pending. `SKIP LOCKED` lets
   * several converters work side by side.
   */
  async claim(): Promise<ClaimedConversion | null> {
    // A converter killed every time it opens this model (out of memory) never reaches `fail`:
    // without this, the abandoned run would be taken again forever.
    await this.dataSource.query(
      `UPDATE model_conversions
          SET status = 'failed', finished_at = now(),
              last_error = 'The converter stopped while working on this model too many times'
        WHERE status = 'running' AND attempts >= $2
          AND started_at < now() - make_interval(mins => $1)`,
      [STALE_RUN_MINUTES, CONVERSION_MAX_ATTEMPTS],
    );
    const rows: ClaimedRow[] = await this.dataSource.query(
      `WITH next AS (
         SELECT c.file_id FROM model_conversions c JOIN files f ON f.id = c.file_id
          WHERE f.scan_status IN ('not_required', 'clean')
            AND ((c.status = 'pending' AND c.available_at <= now())
              OR (c.status = 'running' AND c.started_at < now() - make_interval(mins => $1)))
          ORDER BY c.available_at
          LIMIT 1
          FOR UPDATE OF c SKIP LOCKED
       ), leased AS (
         UPDATE model_conversions c
            SET status = 'running', started_at = now(), attempts = c.attempts + 1
           FROM next WHERE c.file_id = next.file_id
         RETURNING c.file_id, c.attempts
       )
       SELECT l.file_id, l.attempts, f.storage_key, f.name
         FROM leased l JOIN files f ON f.id = l.file_id`,
      [STALE_RUN_MINUTES],
    );
    const row = rows[0];
    if (row === undefined) {
      return null;
    }
    return {
      fileId: row.file_id,
      attempts: row.attempts,
      storageKey: row.storage_key,
      name: row.name,
    };
  }

  async complete(
    fileId: string,
    stored: { key: string; size: number; sha256: string },
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE model_conversions
          SET status = 'done', finished_at = now(), last_error = NULL,
              frag_key = $2, frag_size = $3, frag_sha256 = $4
        WHERE file_id = $1 AND status = 'running'`,
      [fileId, stored.key, stored.size, stored.sha256],
    );
  }

  /** Another try later, or `failed` once the attempts are used up. */
  async fail(claimed: ClaimedConversion, reason: string): Promise<boolean> {
    const exhausted = claimed.attempts >= CONVERSION_MAX_ATTEMPTS;
    await this.dataSource.query(
      `UPDATE model_conversions
          SET status = $2, last_error = $3, finished_at = CASE WHEN $2 = 'failed' THEN now() END,
              available_at = now() + make_interval(secs => $4)
        WHERE file_id = $1 AND status = 'running'`,
      [
        claimed.fileId,
        exhausted ? 'failed' : 'pending',
        reason.slice(0, MAX_ERROR_LENGTH),
        retryDelaySeconds(claimed.attempts),
      ],
    );
    return exhausted;
  }

  /** What the health check and the operator look at (spec OP-05). */
  async stats(): Promise<{ pending: number; running: number; failed: number }> {
    const rows: { status: string; n: string }[] = await this.dataSource.query(
      `SELECT status, count(*) AS n FROM model_conversions GROUP BY status`,
    );
    const count = (status: string): number =>
      Number(rows.find((row) => row.status === status)?.n ?? '0');
    return {
      pending: count('pending'),
      running: count('running'),
      failed: count('failed'),
    };
  }
}
