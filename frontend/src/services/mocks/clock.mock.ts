import { addDays, todayIso } from '@utils/date.utils'

/** Date relative to today, so the demo deadlines always make sense. */
export function day(offset: number): string {
  return addDays(todayIso(), offset)
}

/** Date and time relative to today (for notices and replies). */
export function moment(offsetDays: number, hour = 9): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

/** A copy, so what a screen holds never aliases the in-memory database. Goes through JSON because `structuredClone` rejects Vue reactive proxies (form values). */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

/** Simulated network delay. */
export function wait(milliseconds = 220): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}
