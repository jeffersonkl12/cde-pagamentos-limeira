export interface HealthStatus {
  readonly status: 'ok';
}

export interface DatabaseHealth {
  readonly status: 'up' | 'down';
  readonly latencyMs: number;
}

export interface OutboxHealth {
  /** Messages waiting to be sent (e-mails, webhooks). */
  readonly pending: number;
  /** Minutes the oldest waiting message has been waiting; 0 when none. */
  readonly oldestMinutes: number;
  /** Messages that used every attempt and wait for an operator. */
  readonly dead: number;
  /** True when something has been stuck for longer than the alarm time (spec OP-05). */
  readonly alarm: boolean;
}

export interface DiskHealth {
  /** Share of the volume that holds the files, 0 to 100. */
  readonly usedPercent: number;
  readonly freeBytes: number;
  readonly totalBytes: number;
  /** True from 80% used (spec OP-04). */
  readonly alarm: boolean;
}

export interface DeepHealth extends DatabaseHealth {
  readonly outbox: OutboxHealth | null;
  /** Null when the volume could not be read. */
  readonly disk: DiskHealth | null;
}
