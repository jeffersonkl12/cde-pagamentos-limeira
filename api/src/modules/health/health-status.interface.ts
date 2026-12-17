export interface HealthStatus {
  readonly status: 'ok';
}

export interface DatabaseHealth {
  readonly status: 'up' | 'down';
  readonly latencyMs: number;
}
