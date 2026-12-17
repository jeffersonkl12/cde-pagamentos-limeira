import type {
  AgingBucket,
  InstallmentMilestone,
  InstallmentStatus,
} from '@domain';

/** One installment seen as a payment milestone (spec RF-FIN-04). */
export class MilestoneResponse {
  proposalId!: string;
  /** Null until the project starts. */
  projectId!: string | null;
  worksite!: string;
  clientId!: string;
  clientName!: string;
  n!: number;
  milestone!: InstallmentMilestone;
  percentage!: number;
  valueCents!: number;
  status!: InstallmentStatus;
  releasedAt!: string | null;
  chargeId!: string | null;
  /** Due date of the active charge. */
  dueOn!: string | null;
  /** Calendar days the charge is past due; 0 unless the status is `overdue`. */
  daysOverdue!: number;
  /** How many charges were cancelled and replaced by a new one (RN-FIN-03). */
  reissues!: number;
  paidAt!: string | null;
  method!: string | null;
}

export class StatusTotal {
  status!: InstallmentStatus;
  count!: number;
  valueCents!: number;
}

export class AgingTotal {
  bucket!: AgingBucket;
  count!: number;
  valueCents!: number;
}

export class MonthTotal {
  /** `YYYY-MM`. */
  month!: string;
  count!: number;
  valueCents!: number;
}

export class ClientTotal {
  clientId!: string;
  clientName!: string;
  contractedCents!: number;
  paidCents!: number;
  /** Released and not paid, past or not its due date. */
  openCents!: number;
  overdueCents!: number;
}

export class FinanceReportResponse {
  asOf!: string;
  contractedCents!: number;
  paidCents!: number;
  openCents!: number;
  overdueCents!: number;
  /** Installments of milestones not reached yet. */
  plannedCents!: number;
  byStatus!: StatusTotal[];
  aging!: AgingTotal[];
  paidByMonth!: MonthTotal[];
  byClient!: ClientTotal[];
}
