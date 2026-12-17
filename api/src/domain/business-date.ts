/** A calendar day (`YYYY-MM-DD`) with no time and no zone (spec ADR-07, section 2.3). */
export type BusinessDate = string;

export const BUSINESS_TIME_ZONE = 'America/Sao_Paulo';

const BUSINESS_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isBusinessDate(value: string): boolean {
  if (!BUSINESS_DATE_PATTERN.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The calendar day an instant falls on in the given time zone. */
export function toBusinessDate(
  instant: Date,
  timeZone: string = BUSINESS_TIME_ZONE,
): BusinessDate {
  // The `en-CA` locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}
