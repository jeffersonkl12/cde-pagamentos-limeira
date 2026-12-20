import { ApiError } from '@services/error.service'
import { clone, day, wait } from '@services/mocks/clock.mock'
import { appendLog, db } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { canApproveProposal, canPay, canSeeProposals, isTeam } from '@services/permission.service'
import type { Project, ProjectStage } from '@typings/project.types'
import type { Contract, Installment } from '@typings/proposal.types'
import { addBusinessDays, addDays, todayIso } from '@utils/date.utils'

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

/** `POST /proposals/{id}/contract/send` (and `/resend` after a change request). */
export async function sendContract(proposalId: string): Promise<void> {
  await wait(400)
  const actor = requireMockUser()
  const contract = requireContract(proposalId)
  const proposal = db.proposals.find((item) => item.id === proposalId)
  const masters = db.users.filter(
    (item) => item.clientId === proposal?.clientId && item.role === 'master' && item.active,
  )
  contract.currentVersion = contract.sentAt ? contract.currentVersion + 1 : 1
  contract.sentAt = todayIso()
  contract.signatureDueOn = addBusinessDays(todayIso(), 3)
  contract.changeRequest = null
  contract.stage = 'signature'
  contract.turn = 'client'
  contract.signatories = [
    ...masters.map((person, index) => ({
      id: `sg-c${index}`,
      name: person.name,
      email: person.email,
      side: 'client' as const,
      signedAt: null,
      valid: true,
    })),
    {
      id: 'sg-l',
      name: actor.name,
      email: actor.name,
      side: 'limeira' as const,
      signedAt: todayIso(),
      valid: true,
    },
  ]
}

/** `POST /proposals/{id}/contract/request-change` (client master). */
export async function requestContractChange(proposalId: string, text: string): Promise<void> {
  await wait()
  if (!canApproveProposal(requireMockUser()))
    throw new ApiError('forbidden', 'Só o Master da empresa pode pedir mudanças no contrato.')
  if (!text.trim()) throw new ApiError('text_required', 'Descreva o que deve mudar no contrato.')
  const contract = requireContract(proposalId)
  contract.changeRequest = { text: text.trim(), requestedAt: todayIso() }
  contract.turn = 'limeira'
}

/** The e-signature provider is simulated: confirms the signature of the person who is signed in. */
export async function signContract(proposalId: string): Promise<void> {
  await wait(600)
  const actor = requireMockUser()
  const contract = requireContract(proposalId)
  const signatory = contract.signatories.find(
    (item) => item.side === 'client' && item.name === actor.name && !item.signedAt,
  )
  if (!signatory)
    throw new ApiError('not_a_signatory', 'Você não é signatário pendente deste contrato.')
  signatory.signedAt = todayIso()
  if (contract.signatories.every((item) => item.signedAt)) {
    contract.signedAt = todayIso()
    contract.stage = 'payment'
    contract.turn = 'client'
    const first = contract.installments[0]
    if (first) release(first, proposalId)
  }
}

/** `POST /proposals/{id}/contracting/cancel`. */
export async function cancelContracting(proposalId: string): Promise<void> {
  await wait()
  const contract = requireContract(proposalId)
  contract.stage = 'cancelled'
  const proposal = db.proposals.find((item) => item.id === proposalId)
  if (proposal) proposal.contractingCancelled = true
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

// ---------- Project start ----------

function newStages(): ProjectStage[] {
  const durations = [25, 40, 40, 55, 12]
  let cursor = 0
  return (['preliminary', 'conceptual', 'basic', 'executive', 'delivery'] as const).map(
    (phase, index) => {
      const startOn = day(cursor)
      cursor += durations[index] ?? 20
      const endOn = day(cursor - 1)
      cursor += 3
      return { phase, startOn, endOn, realStartOn: index === 0 ? startOn : null, realEndOn: null }
    },
  )
}

/** `POST /proposals/{id}/start-project` (Limeira): creates the project from a paid and signed contract. */
export async function startProject(proposalId: string): Promise<Project> {
  await wait(500)
  const actor = requireMockUser()
  const contract = requireContract(proposalId)
  const proposal = db.proposals.find((item) => item.id === proposalId)
  if (!proposal || contract.stage !== 'start') {
    throw new ApiError(
      'contract_not_ready',
      'O contrato precisa estar assinado e com a primeira parcela paga.',
    )
  }
  const master = db.users.find(
    (item) => item.clientId === proposal.clientId && item.role === 'master',
  )
  const project: Project = {
    id: String(2621 + db.projects.length),
    clientId: proposal.clientId,
    clientName: db.clients.find((item) => item.id === proposal.clientId)?.tradeName ?? '',
    proposalId,
    worksite: proposal.worksite,
    location: proposal.location,
    plan: proposal.plan ?? proposal.defaultPlan,
    areaM2: proposal.areaM2,
    startOn: day(0),
    valueCents: proposal.valueCents,
    coordLimeira: { id: actor.id, name: actor.name },
    coordClient: master ? { id: master.id, name: master.name } : null,
    assignments: master ? [{ userId: master.id, role: 'coord' }] : [],
    responsibles: {
      ARQ: 'Arq. Marina Lopes',
      EST: 'Eng. Pedro Leonardo',
      HID: 'Eng. Rafael Souza',
      ELE: 'Eng. Carla Nunes',
    },
    cancelled: false,
    archived: false,
    stages: newStages(),
    phases: [],
    thumbnailUrl: null,
  }
  db.projects.push(project)
  proposal.projectId = project.id
  contract.stage = 'started'
  appendLog(project.id, 'start', 'Início do projeto.', actor.name)
  return clone(project)
}

export function plannedEnd(project: Project): string {
  return project.stages.at(-1)?.endOn ?? addDays(todayIso(), 120)
}
