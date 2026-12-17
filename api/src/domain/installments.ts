import { calendarDaysBetween } from './business-days';
import type { BusinessDate } from './business-date';

/**
 * Where an installment stands (spec RF-FIN-04, "marcos de pagamento"). It is
 * derived from rows and never stored, like the stage of a contracting.
 */
export const INSTALLMENT_STATUSES = [
  /** Not released yet: it waits for its milestone. */
  'planned',
  /** Released and billed; the client still has time. */
  'charged',
  /** The charge is past its due date and nobody paid or sent a receipt. */
  'overdue',
  /** The client sent a receipt and waits for Limeira (RN-FIN-03). */
  'receipt_sent',
  /** Limeira returned the receipt; the client has to send another (RN-FIN-03). */
  'receipt_returned',
  'paid',
] as const;

export type InstallmentStatus = (typeof INSTALLMENT_STATUSES)[number];

export interface InstallmentFacts {
  readonly released: boolean;
  readonly paid: boolean;
  /** Due date of the active charge; null when there is none. */
  readonly dueOn: BusinessDate | null;
  /** Status of the latest receipt sent for the installment, when there is one. */
  readonly latestReceipt: 'sent' | 'confirmed' | 'returned' | null;
  readonly today: BusinessDate;
}

/**
 * Paid wins over everything. A receipt waiting for Limeira ends the client's
 * pause even after the due date (RN-FIN-06), so it also wins over overdue.
 */
export function installmentStatus(facts: InstallmentFacts): InstallmentStatus {
  if (facts.paid) {
    return 'paid';
  }
  if (!facts.released) {
    return 'planned';
  }
  if (facts.latestReceipt === 'sent') {
    return 'receipt_sent';
  }
  if (facts.dueOn !== null && facts.dueOn < facts.today) {
    return 'overdue';
  }
  return facts.latestReceipt === 'returned' ? 'receipt_returned' : 'charged';
}

/** Calendar days an unpaid charge is past its due date; 0 when it is not. */
export function daysOverdue(dueOn: BusinessDate, today: BusinessDate): number {
  return Math.max(0, calendarDaysBetween(dueOn, today));
}

export const AGING_BUCKETS = ['1-7', '8-30', '31+'] as const;

export type AgingBucket = (typeof AGING_BUCKETS)[number];

/** The ageing column of an overdue installment, by calendar days late (at least 1). */
export function agingBucket(days: number): AgingBucket {
  if (days <= 7) {
    return '1-7';
  }
  return days <= 30 ? '8-30' : '31+';
}

/** What each installment stands for (spec RN-FIN-01): signing, basic approval, executive approval. */
export const INSTALLMENT_MILESTONES = [
  'contract_signed',
  'basic_approved',
  'executive_approved',
] as const;

export type InstallmentMilestone = (typeof INSTALLMENT_MILESTONES)[number];

export function milestoneOf(n: number): InstallmentMilestone | null {
  return INSTALLMENT_MILESTONES[n - 1] ?? null;
}
