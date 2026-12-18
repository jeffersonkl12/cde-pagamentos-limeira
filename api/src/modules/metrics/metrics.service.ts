import { Injectable, Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { DataSource } from 'typeorm';
import {
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics,
  exponentialBuckets,
} from 'prom-client';
import { HealthService } from '@health';

const UNMATCHED_ROUTE = 'unmatched';
const NS_PER_SECOND = 1e9;
const FAILED_LOGIN_WINDOW_MINUTES = 15;
const JOB_LOOKBACK_DAYS = 8;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const BUCKET_START_SECONDS = 0.005;
const BUCKET_FACTOR = 2;
const BUCKET_COUNT = 12;

/** The pattern of the matched route (`/api/v1/projects/:id`), or a fixed label when none matched. */
function routePattern(route: unknown): string {
  if (typeof route === 'object' && route !== null && 'path' in route) {
    // The catch-all that carries the middleware also answers requests no route matched.
    return typeof route.path === 'string' && !route.path.includes('*')
      ? route.path
      : UNMATCHED_ROUTE;
  }
  return UNMATCHED_ROUTE;
}

interface JobRow {
  readonly job: string;
  readonly type: string;
  readonly at: Date;
  readonly duration_ms: string | null;
}

/**
 * Prometheus metrics (spec OP-03). The request figures live in this process;
 * everything other processes produce (outbox, jobs run by the worker, failed
 * logins, disk) is read from the database or the volume when Prometheus
 * scrapes, so one scrape of the API shows the whole system.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();
  private readonly logger = new Logger(MetricsService.name);
  private readonly requests: Histogram<'method' | 'route' | 'status_class'>;
  private readonly outboxPending: Gauge;
  private readonly outboxDead: Gauge;
  private readonly outboxOldest: Gauge;
  private readonly loginFailures: Gauge;
  private readonly diskUsed: Gauge;
  private readonly diskFree: Gauge;
  private readonly jobDuration: Gauge<'job'>;
  private readonly jobLastRun: Gauge<'job'>;
  private readonly jobLastOk: Gauge<'job'>;

  constructor(
    private readonly dataSource: DataSource,
    private readonly health: HealthService,
  ) {
    const registers = [this.registry];
    collectDefaultMetrics({ register: this.registry, prefix: 'cde_' });
    this.requests = new Histogram({
      name: 'cde_http_request_duration_seconds',
      help: 'HTTP requests by method, route pattern and status class (the count is the rate, 4xx and 5xx the errors).',
      labelNames: ['method', 'route', 'status_class'],
      buckets: exponentialBuckets(
        BUCKET_START_SECONDS,
        BUCKET_FACTOR,
        BUCKET_COUNT,
      ),
      registers,
    });
    this.outboxPending = new Gauge({
      name: 'cde_outbox_pending_messages',
      help: 'Messages waiting to be sent (e-mails, webhooks).',
      registers,
    });
    this.outboxDead = new Gauge({
      name: 'cde_outbox_dead_messages',
      help: 'Messages that used every attempt and wait for an operator.',
      registers,
    });
    this.outboxOldest = new Gauge({
      name: 'cde_outbox_oldest_pending_seconds',
      help: 'How long the oldest waiting message has been waiting.',
      registers,
    });
    this.loginFailures = new Gauge({
      name: 'cde_login_failures_recent',
      help: `Failed sign-ins in the last ${FAILED_LOGIN_WINDOW_MINUTES} minutes.`,
      registers,
    });
    this.diskUsed = new Gauge({
      name: 'cde_disk_used_ratio',
      help: 'Share of the files volume in use, 0 to 1.',
      registers,
    });
    this.diskFree = new Gauge({
      name: 'cde_disk_free_bytes',
      help: 'Free bytes on the files volume.',
      registers,
    });
    this.jobDuration = new Gauge({
      name: 'cde_job_last_duration_seconds',
      help: 'Duration of the last run of each job.',
      labelNames: ['job'],
      registers,
    });
    this.jobLastRun = new Gauge({
      name: 'cde_job_last_run_timestamp_seconds',
      help: 'When each job last ran, whatever the outcome.',
      labelNames: ['job'],
      registers,
    });
    this.jobLastOk = new Gauge({
      name: 'cde_job_last_success',
      help: '1 when the last run of the job succeeded, 0 when it failed.',
      labelNames: ['job'],
      registers,
    });
  }

  /** Express middleware: times every request and labels it with the route pattern, never the raw URL (no unbounded labels). */
  middleware(): (req: Request, res: Response, next: NextFunction) => void {
    return (req, res, next) => {
      const startedAt = process.hrtime.bigint();
      res.on('finish', () => {
        const seconds =
          Number(process.hrtime.bigint() - startedAt) / NS_PER_SECOND;
        const route = routePattern(req.route);
        this.requests.observe(
          {
            method: req.method,
            route,
            status_class: `${Math.floor(res.statusCode / 100)}xx`,
          },
          seconds,
        );
      });
      next();
    };
  }

  get contentType(): string {
    return this.registry.contentType;
  }

  /** The text Prometheus reads. A source that fails is logged and left at its last value, so one broken probe does not hide the rest. */
  async render(): Promise<string> {
    await Promise.all([
      this.guard('outbox and disk', () => this.readHealth()),
      this.guard('failed logins', () => this.readLoginFailures()),
      this.guard('jobs', () => this.readJobs()),
    ]);
    return this.registry.metrics();
  }

  private async guard(what: string, read: () => Promise<void>): Promise<void> {
    try {
      await read();
    } catch (error) {
      this.logger.warn(
        `Could not read ${what} for the metrics: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  private async readHealth(): Promise<void> {
    const deep = await this.health.checkDeep();
    this.outboxPending.set(deep.outbox?.pending ?? 0);
    this.outboxDead.set(deep.outbox?.dead ?? 0);
    this.outboxOldest.set(
      (deep.outbox?.oldestMinutes ?? 0) * SECONDS_PER_MINUTE,
    );
    if (deep.disk !== null) {
      this.diskUsed.set(Number((deep.disk.usedPercent / 100).toFixed(3)));
      this.diskFree.set(deep.disk.freeBytes);
    }
  }

  private async readLoginFailures(): Promise<void> {
    const rows: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM events
        WHERE type = 'login.failed'
          AND occurred_at > now() - make_interval(mins => $1)`,
      [FAILED_LOGIN_WINDOW_MINUTES],
    );
    this.loginFailures.set(Number(rows[0]?.n ?? '0'));
  }

  private async readJobs(): Promise<void> {
    const rows: JobRow[] = await this.dataSource.query(
      `SELECT DISTINCT ON (entity_id)
              entity_id AS job, type, occurred_at AS at,
              details->>'durationMs' AS duration_ms
         FROM events
        WHERE type IN ('job.completed', 'job.failed')
          AND occurred_at > now() - make_interval(days => $1)
        ORDER BY entity_id, occurred_at DESC`,
      [JOB_LOOKBACK_DAYS],
    );
    for (const row of rows) {
      const labels = { job: row.job };
      this.jobDuration.set(
        labels,
        Number(row.duration_ms ?? '0') / MS_PER_SECOND,
      );
      this.jobLastRun.set(labels, new Date(row.at).getTime() / MS_PER_SECOND);
      this.jobLastOk.set(labels, row.type === 'job.completed' ? 1 : 0);
    }
  }
}
