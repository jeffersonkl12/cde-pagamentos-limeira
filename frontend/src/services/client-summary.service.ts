import { CONTRACT_STAGE, type ContractStage, PROPOSAL_STATUS } from '@constants/status.constants'
import type { BoardProject, BoardViewer } from '@typings/project-board.types'
import type { ApiProposal, ApiProposalRequest, ProposalBundle } from '@typings/proposal-view.types'
import type {
  ApiClient,
  ApiMilestone,
  ApiUser,
  ClientIndicator,
  ClientProposalItem,
  ClientSummary,
  ClientTag,
} from '@typings/register.types'
import { maskCnpj } from '@utils/cnpj.utils'
import { diffDays, formatDate, formatMonthLongYear, todayIso } from '@utils/date.utils'
import { countLabel, formatArea, formatCents } from '@utils/format.utils'
import { fetchClients } from './client.service'
import { fetchAllPages } from './pagination.service'
import { fetchClientPeople } from './people.service'
import { fetchBoardProjects } from './project-board.service'
import { isAwaitingContracting } from './proposal-card.service'
import { fetchProposalBundle } from './proposal-view.service'
import { placeOf, readAnswers, requestName } from './request-answers.service'

const CONTRACT_STEP: Record<ContractStage, string> = {
  [CONTRACT_STAGE.contract]: 'contrato a enviar',
  [CONTRACT_STAGE.signature]: 'aguardando assinatura',
  [CONTRACT_STAGE.payment]: '1ª parcela a pagar',
  [CONTRACT_STAGE.start]: 'projeto a iniciar',
  [CONTRACT_STAGE.started]: 'projeto iniciado',
  [CONTRACT_STAGE.cancelled]: 'contratação cancelada',
}

interface ClientData {
  client: ApiClient
  people: ApiUser[]
  projects: BoardProject[]
  proposals: ApiProposal[]
  requests: ApiProposalRequest[]
  milestones: ApiMilestone[]
  contracts: ProposalBundle['contracts']
  installmentCount: number
}

/** "vence hoje", "vence em 3 dias", "venceu em 02/03/2026". */
function deadline(isoDate: string): string {
  const days = diffDays(todayIso(), isoDate)
  if (days < 0) return `venceu em ${formatDate(isoDate)}`
  if (days === 0) return 'vence hoje'
  return days === 1 ? 'vence amanhã' : `vence em ${days} dias`
}

const priceKey = { Lite: 'lite', Full: 'full', Ultra: 'ultra' } as const

const contractStage = (data: ClientData, proposal: ApiProposal): ContractStage =>
  data.contracts[proposal.id]?.stage ?? CONTRACT_STAGE.contract

function contractValue(proposal: ApiProposal): number {
  const plan = proposal.plan ?? proposal.defaultPlan
  const computed = proposal.pricePerM2Cents[priceKey[plan]] * proposal.areaM2
  return proposal.valueCents ?? Math.round(computed)
}

function proposalStatus(data: ClientData, proposal: ApiProposal): string {
  if (isAwaitingContracting(proposal)) {
    return `Em contratação · ${CONTRACT_STEP[contractStage(data, proposal)]}`
  }
  if (proposal.effectiveStatus === PROPOSAL_STATUS.open) {
    return `Aguardando aprovação do cliente · prazo: ${deadline(proposal.expiresOn)}`
  }
  if (proposal.effectiveStatus === PROPOSAL_STATUS.revision) {
    const due = proposal.newVersionDueOn
    return due ? `Nova revisão da Limeira até ${formatDate(due)}` : 'Em revisão pela Limeira'
  }
  if (proposal.effectiveStatus === PROPOSAL_STATUS.expired) {
    return `Expirada em ${formatDate(proposal.expiresOn)}`
  }
  if (proposal.contractingCancelled) {
    return `Contratação cancelada em ${formatDate(proposal.contractingCancelled.at)}`
  }
  return proposal.approvedAt ? `Aprovada em ${formatDate(proposal.approvedAt)}` : 'Aprovada'
}

const isOpenProposal = (proposal: ApiProposal): boolean =>
  proposal.effectiveStatus === PROPOSAL_STATUS.open ||
  proposal.effectiveStatus === PROPOSAL_STATUS.revision ||
  isAwaitingContracting(proposal)

function proposalItem(data: ClientData, proposal: ApiProposal): ClientProposalItem {
  const isApproved = proposal.effectiveStatus === PROPOSAL_STATUS.approved
  const isExpired = proposal.effectiveStatus === PROPOSAL_STATUS.expired
  return {
    id: proposal.id,
    kind: 'proposal',
    status: proposalStatus(data, proposal),
    title: proposal.worksite,
    detail: `${proposal.id} · ${formatArea(proposal.areaM2)} · ${proposal.location}`,
    price: isExpired
      ? null
      : {
          label: isApproved ? 'Plano' : 'Plano recomendado',
          plan: isApproved ? (proposal.plan ?? proposal.defaultPlan) : proposal.defaultPlan,
          total: formatCents(contractValue(proposal)),
        },
    isOpen: isOpenProposal(proposal),
  }
}

function requestItem(request: ApiProposalRequest): ClientProposalItem {
  const answers = readAnswers(request.answers)
  return {
    id: request.id,
    kind: 'request',
    status: `Pedido de proposta · prazo da Limeira: ${deadline(request.responseDueOn)}`,
    title: requestName(answers),
    detail: [request.id, answers.kind, placeOf(answers)].filter(Boolean).join(' · '),
    price: null,
    isOpen: true,
  }
}

function paymentLine(milestone: ApiMilestone, installmentCount: number): string {
  const released = milestone.releasedAt ? `, liberada em ${formatDate(milestone.releasedAt)}` : ''
  return `parcela ${milestone.n} de ${installmentCount} · ${milestone.projectId}${released}`
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0)

function buildSummary(data: ClientData): ClientSummary {
  const { client, projects } = data
  const master = data.people.find((person) => person.role === 'master' && person.active)
  const requests = data.requests.filter((item) => !item.proposalId && !item.outOfScope)
  const contracting = data.proposals.filter(isAwaitingContracting)
  const open = data.proposals.filter(
    (proposal) => isOpenProposal(proposal) && !isAwaitingContracting(proposal),
  )
  // Installments already released and not paid, only of projects that exist.
  const pending = data.milestones.filter(
    (item) => item.projectId && item.releasedAt && item.status !== 'paid',
  )
  const pendingCents = sum(pending.map((item) => item.valueCents))
  const deliveries = sum(projects.map((project) => project.deliveryCount))
  const awaiting = sum(projects.map((project) => project.total))
  const paused = projects.filter((project) => project.isPaused)
  const archived = new Set(projects.filter((item) => item.isArchived).map((item) => item.id))
  const isBlocked = pending.some((item) => item.projectId && archived.has(item.projectId))
  const paid = projects.filter((project) => project.valueCents)

  const indicators: (ClientIndicator | false)[] = [
    projects.length > 0 && {
      text: countLabel(projects.length, 'projeto', 'projetos'),
      tone: 'plain',
    },
    paused.length > 0 && {
      text: countLabel(paused.length, 'pausado', 'pausados'),
      tone: 'strong',
    },
    deliveries > 0 && {
      text: countLabel(deliveries, 'entrega pendente', 'entregas pendentes'),
      tone: 'alert',
    },
    awaiting > 0 && { text: `${awaiting} aguardando o cliente`, tone: 'plain' },
    isBlocked && { text: 'Novos projetos bloqueados', tone: 'alert' },
    requests.length > 0 && {
      text: countLabel(requests.length, 'pedido de proposta', 'pedidos de proposta'),
      tone: 'plain',
    },
    open.length > 0 && {
      text: countLabel(open.length, 'proposta em aberto', 'propostas em aberto'),
      tone: 'plain',
    },
    contracting.length > 0 && {
      text: countLabel(contracting.length, 'proposta em contratação', 'propostas em contratação'),
      tone: 'strong',
    },
    pendingCents > 0 && {
      text: `Pagamento pendente: ${formatCents(pendingCents)}`,
      tone: 'alert',
    },
  ]

  const tags: [ClientTag, boolean][] = [
    ['deliveries', deliveries > 0],
    ['client', awaiting > 0],
    ['paused', paused.length > 0],
    ['proposal', open.length + contracting.length + requests.length > 0],
    ['payment', pendingCents > 0],
  ]

  const legalName = client.legalName === client.tradeName ? '' : `${client.legalName} · `
  const city = client.city ? ` · ${client.city}` : ''
  const proposals = [...data.proposals].sort(
    (a, b) =>
      Number(isOpenProposal(b)) - Number(isOpenProposal(a)) || b.issuedOn.localeCompare(a.issuedOn),
  )

  return {
    id: client.id,
    tradeName: client.tradeName,
    caption: `${legalName}CNPJ ${maskCnpj(client.cnpj)}${city} · cliente desde ${formatMonthLongYear(client.since)}`,
    indicators: indicators.filter((item) => item !== false),
    master: master
      ? { name: master.name, contact: [master.email, master.phone].filter(Boolean).join(' · ') }
      : null,
    totalValue: formatCents(sum(paid.map((project) => project.valueCents ?? 0))),
    contractCount: countLabel(paid.length, 'contrato', 'contratos'),
    deliveries,
    awaiting,
    requestCount: requests.length,
    requestLines: requests.map(
      (item) =>
        `${requestName(readAnswers(item.answers))} · prazo da Limeira: ${deadline(item.responseDueOn)}`,
    ),
    openProposalCount: open.length,
    contractingCount: contracting.length,
    contractingLines: contracting.map(
      (item) =>
        `${item.worksite} · ${CONTRACT_STEP[contractStage(data, item)]} · ${formatCents(contractValue(item))}`,
    ),
    pausedCount: paused.length,
    pendingPayment: pendingCents > 0 ? formatCents(pendingCents) : null,
    paymentLines: pending.map((item) => paymentLine(item, data.installmentCount)),
    projects,
    proposals: [...requests.map(requestItem), ...proposals.map((item) => proposalItem(data, item))],
    openItemCount: open.length + contracting.length + requests.length,
    tags: tags.filter(([, applies]) => applies).map(([tag]) => tag),
    searchText: [
      client.tradeName,
      client.legalName,
      client.cnpj,
      client.city,
      master?.name,
      master?.email,
      ...projects.map((project) => project.searchText),
      ...data.proposals.map((item) => `${item.id} ${item.worksite}`),
      ...requests.map((item) => `${item.id} ${requestName(readAnswers(item.answers))}`),
    ].join(' '),
  }
}

/** Every company with its projects, proposals and pending payments. Limeira master only. */
export async function fetchClientSummaries(viewer: BoardViewer): Promise<ClientSummary[]> {
  const [clients, projects, bundle, milestones] = await Promise.all([
    fetchClients(),
    fetchBoardProjects(viewer),
    fetchProposalBundle(false),
    fetchAllPages<ApiMilestone>('/finance/milestones'),
  ])
  const people = await Promise.all(clients.map((client) => fetchClientPeople(client.id)))
  return clients.map((client, index) => {
    const own = (item: { clientId: string }) => item.clientId === client.id
    return buildSummary({
      client,
      people: people[index] ?? [],
      projects: projects.filter(own),
      proposals: bundle.proposals.filter(own),
      requests: bundle.requests.filter(own),
      milestones: milestones.filter(own),
      contracts: bundle.contracts,
      installmentCount: bundle.rules.installmentPercentages.length,
    })
  })
}
