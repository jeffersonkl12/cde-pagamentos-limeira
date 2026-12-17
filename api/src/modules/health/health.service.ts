import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OUTBOX_STUCK_MINUTES } from '@domain';
import {
  DatabaseHealth,
  DeepHealth,
  HealthStatus,
  OutboxHealth,
} from './health-status.interface';

const NS_PER_MS = 1_000_000;

@Injectable()
export class HealthService {
  constructor(private readonly dataSource: DataSource) {}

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
    };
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
