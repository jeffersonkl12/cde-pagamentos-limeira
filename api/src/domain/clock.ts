import { BusinessDate, toBusinessDate } from './business-date';

/**
 * The only way domain and application code learns the current time (spec 11.3).
 * Production uses `SystemClock`; tests inject a fixed one.
 */
export abstract class Clock {
  abstract now(): Date;

  today(): BusinessDate {
    return toBusinessDate(this.now());
  }
}
