/** Failures after which a message stops being retried and waits for an operator (spec 9.3). */
export const OUTBOX_MAX_ATTEMPTS = 20;

/** A message older than this and still undelivered raises the alarm (spec OP-05). */
export const OUTBOX_STUCK_MINUTES = 30;

const FIRST_RETRY_SECONDS = 30;
const LONGEST_RETRY_SECONDS = 60 * 60;

/**
 * Seconds to wait before the next try, after `failures` failed ones: 30 s,
 * 1 min, 2 min, 4 min... up to one hour (spec 9.3, exponential backoff).
 */
export function retryDelaySeconds(failures: number): number {
  const exponent = Math.max(0, failures - 1);
  return Math.min(FIRST_RETRY_SECONDS * 2 ** exponent, LONGEST_RETRY_SECONDS);
}

/** Whether the message has used every attempt it gets. */
export function isExhausted(failures: number): boolean {
  return failures >= OUTBOX_MAX_ATTEMPTS;
}
