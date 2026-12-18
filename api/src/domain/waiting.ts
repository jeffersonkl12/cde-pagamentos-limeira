import { addBusinessDays, addDays, countBusinessDays } from './business-days';
import type { BusinessDate } from './business-date';

/** A half-open interval `[from, to)` of calendar days in which a party is waiting. */
export interface Interval {
  readonly from: BusinessDate;
  readonly to: BusinessDate;
}

/** Cuts an interval to `[from, to)`; null when nothing is left (spec 18.3.3, step 2). */
export function clip(
  interval: Interval,
  from: BusinessDate,
  to: BusinessDate,
): Interval | null {
  const start = interval.from > from ? interval.from : from;
  const end = interval.to < to ? interval.to : to;
  return start < end ? { from: start, to: end } : null;
}

/** Sorts and merges overlapping or touching intervals: the union, never the sum (spec 18.3.3, step 3). */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = [...intervals]
    .filter((interval) => interval.from < interval.to)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last !== undefined && interval.from <= last.to) {
      merged[merged.length - 1] = {
        from: last.from,
        to: interval.to > last.to ? interval.to : last.to,
      };
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

/**
 * Business days a party waited inside `[from, to)`: clip every interval to the
 * period, merge them, then count the business days of the union (spec 18.3.3).
 */
export function waitedBusinessDays(
  intervals: readonly Interval[],
  from: BusinessDate,
  to: BusinessDate,
): number {
  const clipped = intervals
    .map((interval) => clip(interval, from, to))
    .filter((interval): interval is Interval => interval !== null);
  return mergeIntervals(clipped).reduce(
    (sum, interval) => sum + countBusinessDays(interval.from, interval.to),
    0,
  );
}

/**
 * `base + count` business days, moved later by the business days the project
 * was paused while counting (spec "comPausas", RN-FIN-06). The pauses can push
 * the deadline into more pauses, so it settles by iteration.
 */
export function deadlineWithPauses(
  base: BusinessDate,
  count: number,
  pauses: readonly Interval[],
): BusinessDate {
  let deadline = addBusinessDays(base, count);
  // The counting starts the day after `base`, so a pause on the base day itself costs nothing.
  const countingStart = addDays(base, 1);
  for (let round = 0; round < 50; round += 1) {
    // The deadline day itself counts: a pause covering it pushes the deadline on.
    const paused = waitedBusinessDays(
      pauses,
      countingStart,
      addDays(deadline, 1),
    );
    const next = addBusinessDays(base, count + paused);
    if (next === deadline) {
      return deadline;
    }
    deadline = next;
  }
  return deadline;
}

/**
 * The client's approval deadline: sharing day + 5 business days, plus the
 * business days the client waited for Limeira, so the client never loses time
 * while Limeira makes it wait (spec RN-PRZ-02).
 */
export function approvalDeadline(
  sharedOn: BusinessDate,
  approvalBusinessDays: number,
  limeiraWaitBusinessDays: number,
): BusinessDate {
  return addBusinessDays(
    sharedOn,
    approvalBusinessDays + limeiraWaitBusinessDays,
  );
}
