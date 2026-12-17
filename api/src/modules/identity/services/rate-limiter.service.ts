import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DomainError } from '@common';

export interface RateRule {
  readonly bucket: string;
  /** What is being limited: an IP, an e-mail, or both joined. Lower-case. */
  readonly key: string;
  readonly limit: number;
  readonly windowSeconds: number;
}

interface CountRow {
  n: number;
}

/**
 * Attempt counters kept in the database, never in memory, so every instance
 * sees the same numbers and a restart forgets nothing (spec 2.3, SEG-06).
 * Counting and recording are separate steps: concurrent requests can overshoot
 * a limit slightly, which is acceptable for throttling.
 */
@Injectable()
export class RateLimiter {
  constructor(private readonly dataSource: DataSource) {}

  async isExceeded(rules: readonly RateRule[]): Promise<boolean> {
    for (const rule of rules) {
      const rows: CountRow[] = await this.dataSource.query(
        `SELECT count(*)::int AS n FROM rate_limit_hits
          WHERE bucket = $1 AND key = $2 AND hit_at > now() - make_interval(secs => $3)`,
        [rule.bucket, rule.key, rule.windowSeconds],
      );
      if ((rows[0]?.n ?? 0) >= rule.limit) {
        return true;
      }
    }
    return false;
  }

  async record(rules: readonly RateRule[]): Promise<void> {
    for (const rule of rules) {
      await this.dataSource.query(
        `INSERT INTO rate_limit_hits (bucket, key) VALUES ($1, $2)`,
        [rule.bucket, rule.key],
      );
    }
  }

  async clear(rule: RateRule): Promise<void> {
    await this.dataSource.query(
      `DELETE FROM rate_limit_hits WHERE bucket = $1 AND key = $2`,
      [rule.bucket, rule.key],
    );
  }

  /** For endpoints where every request counts: refuses when over the limit, otherwise records the hit. */
  async hitOrThrow(rules: readonly RateRule[]): Promise<void> {
    if (await this.isExceeded(rules)) {
      throw new DomainError('rate_limited', { rule: 'SEG-06' });
    }
    await this.record(rules);
  }
}
