import type { InstallmentStatus, MilestoneKey } from '@constants/status.constants'

/** `MilestoneResponse`: one installment seen on the payment dashboard. */
export interface Milestone {
  proposalId: string
  projectId: string | null
  worksite: string
  clientId: string
  clientName: string
  n: number
  milestone: MilestoneKey
  percentage: number
  valueCents: number | null
  status: InstallmentStatus
  releasedAt: string | null
  dueOn: string | null
  daysOverdue: number
  paidAt: string | null
}

export interface FinanceReport {
  contractedCents: number
  paidCents: number
  openCents: number
  overdueCents: number
  plannedCents: number
  aging: { bucket: '1-7' | '8-30' | '31+'; count: number; cents: number }[]
}
