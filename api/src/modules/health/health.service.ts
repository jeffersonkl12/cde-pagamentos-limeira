import { Injectable } from '@nestjs/common';
import { statfs } from 'node:fs/promises';
import type { StatsFs } from 'node:fs';
import { dirname } from 'node:path';
import { DataSource } from 'typeorm';
import { AppConfig } from '@config';
import { OUTBOX_STUCK_MINUTES } from '@domain';
import {
  DatabaseHealth,
  DeepHealth,
  DiskHealth,
  HealthStatus,
  OutboxHealth,
} from './health-status.interface';

const NS_PER_MS = 1_000_000;
const PERCENT = 100;
/** Disk use that raises the alarm (spec OP-04). */
export const DISK_ALARM_PERCENT = 80;

/** Stats of the volume a folder is on; a folder that does not exist yet counts as the volume it would be created on. */
async function statvolume(folder: string): Promise<StatsFs> {
  try {
    return await statfs(folder);
  } catch (error) {
    const parent = dirname(folder);
    if (parent === folder) {
      throw error;
    }
    return statvolume(parent);
  }
}

@Injectable()
export class HealthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfig,
  ) {}

  /** Liveness: the process is up. Deliberately does not touch the database. */
  check(): HealthStatus {
    return { status: 'ok' };
  }

  /** Readiness of the database, for the deep health check (spec 8.3 `/saude/profunda`). */
  async checkDatabase(): Promise<DatabaseHealth> {
    const startedAt = process.hrtime.bigint();
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'up', latencyMs: this.elapsedMs(startedAt) };
    } catch {
      return { status: 'down', latencyMs: this.elapsedMs(startedAt) };
    }
  }

  /** The database probe plus the state of the outbox, so an operator sees stuck e-mails and webhooks. */
  async checkDeep(): Promise<DeepHealth> {
    const database = await this.checkDatabase();
    return {
      ...database,
      outbox: database.status === 'up' ? await this.checkOutbox() : null,
      disk: await this.checkDisk(),
    };
  }

  /** The volume that holds the stored files: a full disk stops every upload and every backup (spec OP-04). */
  async checkDisk(): Promise<DiskHealth | null> {
    try {
      const stats = await statvolume(this.config.filesDir);
      const totalBytes = stats.blocks * stats.bsize;
      const freeBytes = stats.bavail * stats.bsize;
      const usedPercent =
        totalBytes === 0
          ? 0
          : Math.round(
              ((totalBytes - stats.bfree * stats.bsize) / totalBytes) *
                PERCENT *
                10,
            ) / 10;
      return {
        usedPercent,
        freeBytes,
        totalBytes,
        alarm: usedPercent >= DISK_ALARM_PERCENT,
      };
    } catch {
      return null;
    }
  }

  private async checkOutbox(): Promise<OutboxHealth | null> {
    try {
      const rows: { pending: string; oldest: string | null; dead: string }[] =
        await this.dataSource.query(
          `SELECT count(*) FILTER (WHERE processed_at IS NULL AND dead_at IS NULL) AS pending,
                  floor(extract(epoch FROM now() - min(created_at) FILTER (WHERE processed_at IS NULL)) / 60) AS oldest,
                  count(*) FILTER (WHERE dead_at IS NOT NULL) AS dead
             FROM outbox WHERE processed_at IS NULL`,
        );
      const row = rows[0];
      const oldestMinutes = Number(row?.oldest ?? '0');
      const dead = Number(row?.dead ?? '0');
      return {
        pending: Number(row?.pending ?? '0'),
        oldestMinutes,
        dead,
        alarm: dead > 0 || oldestMinutes > OUTBOX_STUCK_MINUTES,
      };
    } catch {
      return null;
    }
  }

  private elapsedMs(startedAt: bigint): number {
    return Number(process.hrtime.bigint() - startedAt) / NS_PER_MS;
  }
}
