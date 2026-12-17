import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuditService } from '@audit';
import type { JsonValue } from '@common';
import { TransactionService } from '@database';

export type JobOutcome =
  | { readonly ran: true; readonly result: JsonValue }
  | { readonly ran: false; readonly reason: 'locked' | 'failed' };

/**
 * Runs one named job at a time across every worker (spec section 10): a
 * session-level advisory lock on a connection of its own keeps a second
 * worker, or a slow previous run, from running the job twice. Every run
 * leaves an audit event with its outcome. A failing job is logged and
 * recorded; it never stops the scheduler.
 */
@Injectable()
export class JobRunner {
  private readonly logger = new Logger(JobRunner.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  async run(name: string, work: () => Promise<JsonValue>): Promise<JobOutcome> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    try {
      const locked: unknown = await runner.query(
        `SELECT pg_try_advisory_lock(hashtext($1)) AS ok`,
        [`cde.job.${name}`],
      );
      if (!isLockGranted(locked)) {
        return { ran: false, reason: 'locked' };
      }
      try {
        return await this.execute(name, work);
      } finally {
        await runner.query(`SELECT pg_advisory_unlock(hashtext($1))`, [
          `cde.job.${name}`,
        ]);
      }
    } finally {
      await runner.release();
    }
  }

  private async execute(
    name: string,
    work: () => Promise<JsonValue>,
  ): Promise<JobOutcome> {
    const startedAt = Date.now();
    try {
      const result = await work();
      await this.record(name, 'job.completed', startedAt, { result });
      return { ran: true, result };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown error';
      this.logger.error(`Job ${name} failed: ${reason}`);
      await this.record(name, 'job.failed', startedAt, {
        error: reason.slice(0, 300),
      });
      return { ran: false, reason: 'failed' };
    }
  }

  private async record(
    name: string,
    type: string,
    startedAt: number,
    details: { readonly [key: string]: JsonValue },
  ): Promise<void> {
    try {
      await this.transactions.run((manager) =>
        this.audit.record(manager, {
          type,
          summary: `Job ${name}`,
          entity: 'job',
          entityId: name,
          details: { ...details, durationMs: Date.now() - startedAt },
        }),
      );
    } catch (error) {
      this.logger.error(
        `Could not record the run of ${name}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }
}

function isLockGranted(rows: unknown): boolean {
  if (!Array.isArray(rows)) {
    return false;
  }
  const first: unknown = rows[0];
  return (
    typeof first === 'object' &&
    first !== null &&
    'ok' in first &&
    first.ok === true
  );
}
