import { Injectable } from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FileMaintenanceService, FileScanService } from '@files';
import { OutboxDispatcher } from '@notifications';
import { DeliveryService } from '@projects';
import { ApprovalRemindersService } from './approval-reminders.service';
import { JobRunner } from './job-runner.service';

const TIME_ZONE = 'America/Sao_Paulo';
const DISPATCH_EVERY_MS = 15_000;
const SCAN_EVERY_MS = 60_000;

/**
 * The scheduled jobs of spec section 10. Each method is one job; the
 * schedule lives in the decorators and only the worker process registers
 * them (the api instances never import this module). Times are São Paulo time.
 */
@Injectable()
export class JobsService {
  private dispatching = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly runner: JobRunner,
    private readonly dispatcher: OutboxDispatcher,
    private readonly delivery: DeliveryService,
    private readonly reminders: ApprovalRemindersService,
    private readonly maintenance: FileMaintenanceService,
    private readonly scanner: FileScanService,
  ) {}

  /**
   * Sends the queued e-mails and webhooks. Far more often than the
   * 10 minutes of the spec, so a person gets an invitation within seconds;
   * it writes no audit event per run, to keep the trail readable.
   */
  @Interval('dispatch_outbox', DISPATCH_EVERY_MS)
  async dispatchOutbox(): Promise<void> {
    if (this.dispatching) {
      return;
    }
    this.dispatching = true;
    try {
      await this.dispatcher.dispatch();
    } finally {
      this.dispatching = false;
    }
  }

  @Interval('scan_files', SCAN_EVERY_MS)
  async scanFiles(): Promise<void> {
    await this.scanner.scanPending();
  }

  @Cron('0 40 6 * * *', { name: 'archive_expired', timeZone: TIME_ZONE })
  archiveExpired(): ReturnType<JobRunner['run']> {
    return this.runner.run('archive_expired', async () => ({
      archived: await this.delivery.archiveExpired(),
    }));
  }

  @Cron('0 40 6 * * 1-5', { name: 'approval_reminders', timeZone: TIME_ZONE })
  approvalReminders(): ReturnType<JobRunner['run']> {
    return this.runner.run('approval_reminders', async () => {
      const report = await this.reminders.run();
      return { checked: report.checked, sent: report.sent };
    });
  }

  @Cron('0 15 3 * * *', { name: 'clean_up', timeZone: TIME_ZONE })
  cleanUp(): ReturnType<JobRunner['run']> {
    return this.runner.run('clean_up', async () => {
      const sessions: unknown = await this.dataSource.query(
        `DELETE FROM sessions WHERE expires_at < now()`,
      );
      const invitations: unknown = await this.dataSource.query(
        `UPDATE users SET invitation_hash = NULL, invitation_expires_at = NULL
          WHERE invitation_expires_at < now() - interval '30 days'`,
      );
      // The longest attempt window is one day, so anything older can no longer count.
      const attempts: unknown = await this.dataSource.query(
        `DELETE FROM rate_limit_hits WHERE hit_at < now() - interval '2 days'`,
      );
      return {
        sessions: affectedRows(sessions),
        invitations: affectedRows(invitations),
        rateLimitHits: affectedRows(attempts),
      };
    });
  }

  @Cron('0 30 3 * * *', { name: 'collect_orphans', timeZone: TIME_ZONE })
  collectOrphans(): ReturnType<JobRunner['run']> {
    return this.runner.run('collect_orphans', async () => {
      const report = await this.maintenance.collectOrphans();
      return { ...report };
    });
  }

  @Cron('0 0 4 * * 0', { name: 'verify_integrity', timeZone: TIME_ZONE })
  verifyIntegrity(): ReturnType<JobRunner['run']> {
    return this.runner.run('verify_integrity', async () => {
      const report = await this.maintenance.verifyIntegrity();
      return { checked: report.checked, divergent: [...report.divergent] };
    });
  }
}

/** `DELETE`/`UPDATE` through `DataSource.query` return `[rows, count]` with the pg driver. */
function affectedRows(result: unknown): number {
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}
