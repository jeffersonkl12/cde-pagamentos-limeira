import { businessDaysBetween, isBusinessDay } from './business-days';
import type { BusinessDate } from './business-date';

/** Days between two reminders once a deadline has passed (spec RN-PRZ-05). */
export const OVERDUE_REMINDER_EVERY_BUSINESS_DAYS = 3;

/** Reminders before a client's approval deadline: this many business days ahead (spec RN-PRZ-05). */
export const APPROVAL_LEAD_BUSINESS_DAYS = 2;

export type ReminderMoment = 'ahead' | 'due' | 'overdue';

export interface DeadlineReminder {
  readonly moment: ReminderMoment;
  /** Stable name of the moment, used to send each reminder once: `T-2`, `D0`, `L+3`... */
  readonly marker: string;
}

/**
 * Which reminder, if any, a deadline asks for today: `leadDays` business days
 * before, on the day, and then every 3 business days while overdue. Only on
 * business days (spec RN-PRZ-05). The caller sends each marker once.
 */
export function deadlineReminder(
  dueOn: BusinessDate,
  today: BusinessDate,
  leadDays: number = APPROVAL_LEAD_BUSINESS_DAYS,
): DeadlineReminder | null {
  if (!isBusinessDay(today)) {
    return null;
  }
  if (today === dueOn) {
    return { moment: 'due', marker: 'D0' };
  }
  if (today < dueOn) {
    return businessDaysBetween(today, dueOn) === leadDays
      ? { moment: 'ahead', marker: `T-${leadDays}` }
      : null;
  }
  const late = businessDaysBetween(dueOn, today);
  return late > 0 && late % OVERDUE_REMINDER_EVERY_BUSINESS_DAYS === 0
    ? { moment: 'overdue', marker: `L+${late}` }
    : null;
}
