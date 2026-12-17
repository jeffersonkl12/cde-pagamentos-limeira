import type { BusinessDate } from './business-date';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const SATURDAY = 6;
const SUNDAY = 0;

function toUtc(date: BusinessDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function fromUtc(date: Date): BusinessDate {
  return date.toISOString().slice(0, 10);
}

/** Calendar days, no zone: the date arithmetic of spec ADR-07. */
export function addDays(date: BusinessDate, days: number): BusinessDate {
  return fromUtc(new Date(toUtc(date).getTime() + days * MS_PER_DAY));
}

export function isBusinessDay(date: BusinessDate): boolean {
  const weekday = toUtc(date).getUTCDay();
  return weekday !== SATURDAY && weekday !== SUNDAY;
}

/**
 * Starts the day after `date` and counts `count` Monday-to-Friday days
 * (spec 18.3.1: `addBusinessDays(Friday, 1)` is Monday). Holidays are not
 * modelled yet: decision D-03 is open (docs/SUPOSICOES.md).
 */
export function addBusinessDays(
  date: BusinessDate,
  count: number,
): BusinessDate {
  let current = date;
  let remaining = count;
  while (remaining > 0) {
    current = addDays(current, 1);
    if (isBusinessDay(current)) {
      remaining -= 1;
    }
  }
  return current;
}

/** Business days in the interval `(from, to]`; zero when `to` is not after `from`. */
export function businessDaysBetween(
  from: BusinessDate,
  to: BusinessDate,
): number {
  let count = 0;
  let current = from;
  while (current < to) {
    current = addDays(current, 1);
    if (isBusinessDay(current)) {
      count += 1;
    }
  }
  return count;
}

/** Calendar days from `from` to `to`; negative when `to` is earlier. */
export function calendarDaysBetween(
  from: BusinessDate,
  to: BusinessDate,
): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / MS_PER_DAY);
}

/** Business days `d` with `from <= d < toExclusive`: the days a half-open waiting interval covers. */
export function countBusinessDays(
  from: BusinessDate,
  toExclusive: BusinessDate,
): number {
  let count = 0;
  for (let day = from; day < toExclusive; day = addDays(day, 1)) {
    if (isBusinessDay(day)) {
      count += 1;
    }
  }
  return count;
}
