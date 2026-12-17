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

export interface DeepHealth extends DatabaseHealth {
  readonly outbox: OutboxHealth | null;
}
