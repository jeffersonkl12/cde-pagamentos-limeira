import { ApiError } from '@services/error.service'
import { clone, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { canPay, canSeeProposals, isTeam } from '@services/permission.service'
import type { Contract, Installment } from '@typings/proposal.types'
import { addBusinessDays, todayIso } from '@utils/date.utils'

function requireContract(proposalId: string): Contract {
  const actor = requireMockUser()
  const proposal = db.proposals.find((item) => item.id === proposalId)
  const contract = db.contracts[proposalId]
  if (
    !proposal ||
    !contract ||
    !canSeeProposals(actor) ||
    (!isTeam(actor) && proposal.clientId !== actor.clientId)
  ) {
    throw new ApiError('not_found', 'Contrato não encontrado.')
  }
  return contract
}

function requireInstallment(contract: Contract, n: number): Installment {
  const installment = contract.installments.find((item) => item.n === n)
  if (!installment) throw new ApiError('not_found', 'Parcela não encontrada.')
  return installment
}

/** Releases an installment: Limeira issues the charge (Pix and boleto) due in 3 business days. */
function release(installment: Installment, proposalId: string): void {
  installment.status = 'charged'
  installment.releasedAt = todayIso()
  installment.dueOn = addBusinessDays(todayIso(), 3)
  const reference = `${proposalId.replace(/\D/g, '')}${installment.n}`
  installment.charge = {
    id: `COB-${reference}`,
    pix: `00020126580014BR.GOV.BCB.PIX0136limeira-${reference}-0001520400005303986540${installment.n}5802BR5918LIMEIRA ENGENHARIA6014RIO DE JANEIRO6304A1F3`,
    boleto: `34191.79001 01043.${reference.padStart(5, '0')} 91020.150008 1 ${String(installment.valueCents).padStart(10, '0')}`,
  }
}

function refreshStage(contract: Contract): void {
  if (contract.stage === 'payment' && contract.installments[0]?.status === 'paid')
    contract.stage = 'start'
}

/** `GET /proposals/{id}/contract`. */
export async function fetchContract(proposalId: string): Promise<Contract | null> {
  await wait(140)
  const actor = requireMockUser()
  const proposal = db.proposals.find((item) => item.id === proposalId)
  if (!proposal || !canSeeProposals(actor)) return null
  const contract = db.contracts[proposalId]
  return contract ? clone(contract) : null
}

// ---------- Installments ----------

/** `POST /proposals/{id}/installments/{n}/receipts`. */
export async function sendReceipt(proposalId: string, n: number, fileName: string): Promise<void> {
  await wait(500)
  if (!canPay(requireMockUser()))
    throw new ApiError('forbidden', 'Só Master e Financeiro enviam comprovantes.')
  const installment = requireInstallment(requireContract(proposalId), n)
  installment.receipts.push({
    id: `rc-${installment.receipts.length + 1}`,
    fileName,
    sentAt: todayIso(),
    status: 'sent',
    returnReason: '',
  })
  installment.status = 'receipt_sent'
}

/** `.../receipts/{receiptId}/confirm` and `/return` (Limeira). */
export async function reviewReceipt(
  proposalId: string,
  n: number,
  decision: 'confirmed' | 'returned',
  reason = '',
): Promise<void> {
  await wait()
  const contract = requireContract(proposalId)
  const installment = requireInstallment(contract, n)
  const receipt = installment.receipts.at(-1)
  if (!receipt) throw new ApiError('not_found', 'Comprovante não encontrado.')
  receipt.status = decision
  receipt.returnReason = reason
  if (decision === 'confirmed') {
    installment.status = 'paid'
    installment.paidAt = todayIso()
    installment.method = 'pix'
    refreshStage(contract)
  } else {
    installment.status = 'receipt_returned'
  }
}

/** `POST /proposals/{id}/installments/{n}/charge` (Limeira releases a charge). */
export async function chargeInstallment(proposalId: string, n: number): Promise<void> {
  await wait()
  release(requireInstallment(requireContract(proposalId), n), proposalId)
}

/** `POST /proposals/{id}/installments/{n}/mark-paid`. */
export async function markInstallmentPaid(proposalId: string, n: number): Promise<void> {
  await wait()
  const contract = requireContract(proposalId)
  const installment = requireInstallment(contract, n)
  installment.status = 'paid'
  installment.paidAt = todayIso()
  installment.method = 'pix'
  refreshStage(contract)
}
