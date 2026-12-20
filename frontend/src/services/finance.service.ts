import type { MilestoneKey } from '@constants/status.constants'
import { ApiError } from '@services/error.service'
import { clone, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { canSeePayments, isTeam } from '@services/permission.service'
import type { FinanceReport, Milestone } from '@typings/finance.types'
import { diffDays, todayIso } from '@utils/date.utils'

const MILESTONE_BY_N: MilestoneKey[] = ['contract_signed', 'basic_approved', 'executive_approved']

/** `GET /finance/milestones`: every installment of the contracts the person can see. */
export async function fetchMilestones(): Promise<Milestone[]> {
  await wait()
  const actor = requireMockUser()
  if (!canSeePayments(actor)) throw new ApiError('forbidden', 'Você não tem acesso aos pagamentos.')
  const milestones: Milestone[] = []
  for (const proposal of db.proposals) {
    if (!isTeam(actor) && proposal.clientId !== actor.clientId) continue
    const contract = db.contracts[proposal.id]
    if (!contract || contract.stage === 'cancelled') continue
    const clientName = db.clients.find((item) => item.id === proposal.clientId)?.tradeName ?? ''
    for (const installment of contract.installments) {
      const late =
        installment.dueOn && installment.status !== 'paid' && installment.dueOn < todayIso()
      milestones.push({
        proposalId: proposal.id,
        projectId: proposal.projectId,
        worksite: proposal.worksite,
        clientId: proposal.clientId,
        clientName,
        n: installment.n,
        milestone: MILESTONE_BY_N[installment.n - 1] ?? 'contract_signed',
        percentage: installment.percentage,
        valueCents: installment.valueCents,
        status: late && installment.status === 'charged' ? 'overdue' : installment.status,
        releasedAt: installment.releasedAt,
        dueOn: installment.dueOn,
        daysOverdue: late && installment.dueOn ? diffDays(installment.dueOn, todayIso()) : 0,
        paidAt: installment.paidAt,
      })
    }
  }
  return clone(milestones)
}

/** `GET /finance/report`. */
export async function fetchFinanceReport(): Promise<FinanceReport> {
  const milestones = await fetchMilestones()
  const sum = (filter: (item: Milestone) => boolean): number =>
    milestones.filter(filter).reduce((total, item) => total + (item.valueCents ?? 0), 0)
  const overdue = milestones.filter((item) => item.status === 'overdue')
  const bucket = (from: number, to: number) =>
    overdue.filter((item) => item.daysOverdue >= from && item.daysOverdue <= to)
  const row = (name: '1-7' | '8-30' | '31+', items: Milestone[]) => ({
    bucket: name,
    count: items.length,
    cents: items.reduce((total, item) => total + (item.valueCents ?? 0), 0),
  })
  return {
    contractedCents: sum(() => true),
    paidCents: sum((item) => item.status === 'paid'),
    openCents: sum((item) => ['charged', 'receipt_sent', 'receipt_returned'].includes(item.status)),
    overdueCents: sum((item) => item.status === 'overdue'),
    plannedCents: sum((item) => item.status === 'planned'),
    aging: [row('1-7', bucket(1, 7)), row('8-30', bucket(8, 30)), row('31+', bucket(31, 9999))],
  }
}
