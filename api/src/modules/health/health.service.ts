import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DatabaseHealth, HealthStatus } from './health-status.interface';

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

  private elapsedMs(startedAt: bigint): number {
    return Number(process.hrtime.bigint() - startedAt) / NS_PER_MS;
  }
}
