import { ApiError } from '@services/error.service'
import { clone, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { canApproveProposal, canSeeProposals, isTeam } from '@services/permission.service'
import type {
  Contract,
  Proposal,
  ProposalAdjustmentInput,
  ProposalApprovalInput,
  ProposalIssueInput,
  ProposalRequest,
  ProposalRequestInput,
} from '@typings/proposal.types'
import { addBusinessDays, addDays, todayIso } from '@utils/date.utils'

function clientName(clientId: string): string {
  return db.clients.find((item) => item.id === clientId)?.tradeName ?? ''
}

function present(proposal: Proposal): Proposal {
  const expired = proposal.status === 'open' && proposal.expiresOn < todayIso()
  return {
    ...clone(proposal),
    effectiveStatus: expired ? 'expired' : proposal.status,
    clientName: clientName(proposal.clientId),
  }
}

function requireProposal(proposalId: string): Proposal {
  const actor = requireMockUser()
  const proposal = db.proposals.find((item) => item.id === proposalId)
  if (
    !proposal ||
    !canSeeProposals(actor) ||
    (!isTeam(actor) && proposal.clientId !== actor.clientId)
  ) {
    throw new ApiError('not_found', 'Proposta não encontrada.')
  }
  return proposal
}

/** `GET /proposals`. */
export async function fetchProposals(): Promise<Proposal[]> {
  await wait()
  const actor = requireMockUser()
  if (!canSeeProposals(actor)) return []
  return db.proposals
    .filter((item) => isTeam(actor) || item.clientId === actor.clientId)
    .map(present)
    .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))
}

/** `GET /proposals/{id}`. */
export async function fetchProposal(proposalId: string): Promise<Proposal> {
  await wait(140)
  return present(requireProposal(proposalId))
}

/** `POST /proposals/{id}/request-adjustments` (client master). */
export async function requestProposalAdjustments(
  proposalId: string,
  input: ProposalAdjustmentInput,
): Promise<void> {
  await wait()
  const actor = requireMockUser()
  if (!canApproveProposal(actor))
    throw new ApiError('forbidden', 'Só o Master da empresa pode pedir ajustes na proposta.')
  if (!input.notes.trim())
    throw new ApiError('notes_required', 'Descreva o que deve mudar na proposta.')
  const proposal = requireProposal(proposalId)
  proposal.status = 'revision'
  proposal.adjustments = {
    notes: input.notes.trim(),
    requestedAt: todayIso(),
    requestedBy: actor.name,
  }
  proposal.newVersionDueOn = addBusinessDays(todayIso(), 3)
}

/** `POST /proposals/{id}/approve`: starts the contracting. */
export async function approveProposal(
  proposalId: string,
  input: ProposalApprovalInput,
): Promise<Contract> {
  await wait(400)
  const actor = requireMockUser()
  if (!canApproveProposal(actor))
    throw new ApiError('forbidden', 'Só o Master da empresa pode aprovar a proposta.')
  const proposal = requireProposal(proposalId)
  if (present(proposal).effectiveStatus !== 'open') {
    throw new ApiError('proposal_not_open', 'Esta proposta não está mais aberta para aprovação.')
  }
  const valueCents = proposal.areaM2 * (proposal.pricePerM2Cents[input.plan] ?? 0)
  proposal.status = 'approved'
  proposal.plan = input.plan
  proposal.valueCents = valueCents
  proposal.approvedAt = todayIso()
  proposal.approvalNotes = input.notes
  const contract: Contract = {
    proposalId,
    valueCents,
    stage: 'contract',
    turn: 'limeira',
    sendDueOn: addBusinessDays(todayIso(), 1),
    sentAt: null,
    signatureDueOn: null,
    signedAt: null,
    changeRequest: null,
    currentVersion: 1,
    fileName: `Contrato_${proposalId}.pdf`,
    signatories: [],
    installments: [
      { n: 1, percentage: 40, milestone: 'Assinatura do contrato' },
      { n: 2, percentage: 30, milestone: 'Aprovação do projeto básico' },
      { n: 3, percentage: 30, milestone: 'Aprovação do projeto executivo' },
    ].map((share) => ({
      ...share,
      valueCents: Math.round((valueCents * share.percentage) / 100),
      status: 'planned',
      releasedAt: null,
      dueOn: null,
      paidAt: null,
      method: null,
      charge: null,
      receipts: [],
    })),
  }
  db.contracts[proposalId] = contract
  return clone(contract)
}

/** `POST /proposals/{id}/renew`: gives an expired proposal a new validity. */
export async function renewProposal(proposalId: string, validityDays: 7 | 15 | 30): Promise<void> {
  await wait()
  const proposal = requireProposal(proposalId)
  proposal.validityDays = validityDays
  proposal.issuedOn = todayIso()
  proposal.expiresOn = addDays(todayIso(), validityDays)
  proposal.status = 'open'
}

/** `PUT /proposals/{id}/do-not-pester`. */
export async function setDoNotPester(proposalId: string, value: boolean): Promise<void> {
  await wait(100)
  requireProposal(proposalId).doNotPester = value
}

// ---------- Proposal requests ----------

/** `GET /proposal-requests`. */
export async function fetchProposalRequests(): Promise<ProposalRequest[]> {
  await wait()
  const actor = requireMockUser()
  return clone(
    db.requests
      .filter((item) => isTeam(actor) || item.clientId === actor.clientId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  )
}

/** `POST /proposal-requests`. */
export async function createProposalRequest(input: ProposalRequestInput): Promise<ProposalRequest> {
  await wait(500)
  const actor = requireMockUser()
  if (!actor.clientId) throw new ApiError('forbidden', 'Só clientes fazem pedidos de proposta.')
  const request: ProposalRequest = {
    id: `PED-2026-${String(db.requests.length + 7).padStart(3, '0')}`,
    clientId: actor.clientId,
    clientName: clientName(actor.clientId),
    createdAt: todayIso(),
    createdBy: actor.name,
    disciplines: input.disciplines,
    answers: input.answers,
    proposalId: null,
    outOfScope: null,
    responseDueOn: addBusinessDays(todayIso(), 2),
  }
  db.requests.push(request)
  return clone(request)
}

/** `POST /proposal-requests/{id}/out-of-scope` (Limeira). */
export async function markOutOfScope(requestId: string, reason: string): Promise<void> {
  await wait()
  const request = db.requests.find((item) => item.id === requestId)
  if (!request) throw new ApiError('not_found', 'Pedido não encontrado.')
  if (!reason.trim())
    throw new ApiError(
      'reason_required',
      'Explique ao cliente por que o pedido está fora do escopo.',
    )
  request.outOfScope = { reason: reason.trim(), at: todayIso() }
}

/** `POST /proposals` (Limeira turns a request into a proposal). */
export async function issueProposal(input: ProposalIssueInput): Promise<Proposal> {
  await wait(400)
  const request = db.requests.find((item) => item.id === input.requestId)
  if (!request) throw new ApiError('not_found', 'Pedido não encontrado.')
  const proposal: Proposal = {
    id: `PROP-2026-${String(db.proposals.length + 40).padStart(3, '0')}`,
    clientId: request.clientId,
    requestId: request.id,
    worksite: request.answers.name,
    location: request.answers.address,
    areaM2: input.areaM2,
    issuedOn: todayIso(),
    validityDays: input.validityDays,
    expiresOn: addDays(todayIso(), input.validityDays),
    defaultPlan: input.defaultPlan,
    pricePerM2Cents: input.pricePerM2Cents,
    revision: 'R01',
    status: 'open',
    effectiveStatus: 'open',
    plan: null,
    valueCents: null,
    approvedAt: null,
    approvalNotes: '',
    adjustments: null,
    newVersionDueOn: null,
    doNotPester: false,
    contractingCancelled: false,
    projectId: null,
  }
  db.proposals.push(proposal)
  request.proposalId = proposal.id
  return present(proposal)
}

/** `POST /proposals/{id}/revisions` (Limeira sends the revised proposal). */
export async function reviseProposal(
  proposalId: string,
  input: Pick<ProposalIssueInput, 'areaM2' | 'validityDays' | 'pricePerM2Cents'>,
): Promise<void> {
  await wait(400)
  const proposal = requireProposal(proposalId)
  const next = Number(proposal.revision.slice(1)) + 1
  proposal.revision = `R${String(next).padStart(2, '0')}`
  proposal.areaM2 = input.areaM2
  proposal.pricePerM2Cents = input.pricePerM2Cents
  proposal.validityDays = input.validityDays
  proposal.issuedOn = todayIso()
  proposal.expiresOn = addDays(todayIso(), input.validityDays)
  proposal.status = 'open'
  proposal.adjustments = null
  proposal.newVersionDueOn = null
}
