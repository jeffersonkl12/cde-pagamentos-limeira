import { PLAN, type Plan } from '@constants/phase.constants'
import { PLAN_INCLUDES, PROPOSAL_SEGMENT } from '@constants/proposal.constants'
import { CONTRACT_STAGE, PROPOSAL_STATUS } from '@constants/status.constants'
import {
  mapsHref,
  placeOf,
  readAnswers,
  requestName,
  requestSentence,
  summaryRows,
} from '@services/request-answers.service'
import type {
  ApiContract,
  ApiProposal,
  ApiProposalRequest,
  PlanOption,
  ProposalAction,
  ProposalBundle,
  ProposalCardView,
  ProposalDecision,
  ProposalReaderView,
  ProposalViewer,
  RequestDetails,
} from '@typings/proposal-view.types'
import { describeDeadline, formatDate } from '@utils/date.utils'
import { countLabel, formatArea, formatCents, listPt } from '@utils/format.utils'
import { fileUrl } from './project-view.service'

const PRICE_KEY = { Lite: 'lite', Full: 'full', Ultra: 'ultra' } as const

/** What each installment waits for, in the order they are charged. */
const INSTALLMENT_MILESTONES = [
  'na assinatura do contrato',
  'na aprovação do projeto básico',
  'na aprovação do projeto executivo',
]

/** Approved and not yet a project nor cancelled: the contracting is running. */
export function isAwaitingContracting(proposal: ApiProposal): boolean {
  return (
    proposal.effectiveStatus === PROPOSAL_STATUS.approved &&
    proposal.projectId === null &&
    proposal.contractingCancelled === null
  )
}

// ---------- Shared wording ----------

const deadline = (isoDate: string): string =>
  `${formatDate(isoDate)} (${describeDeadline(isoDate)})`

const revisionCode = (revision: number): string => `R${String(revision).padStart(2, '0')}`

const totalCents = (proposal: ApiProposal, plan: Plan): number =>
  Math.round(proposal.pricePerM2Cents[PRICE_KEY[plan]] * proposal.areaM2)

const joined = (parts: (string | null | undefined)[]): string => parts.filter(Boolean).join(' · ')

// ---------- Request cards ----------

function requestFacts(request: ApiProposalRequest, clientName: string | undefined): string {
  const answers = readAnswers(request.answers)
  const { kind, floors, landAreaM2 } = answers
  return joined([
    clientName,
    kind,
    floors === null ? null : countLabel(floors, 'pavimento', 'pavimentos'),
    landAreaM2 === null ? null : `terreno de ${formatArea(landAreaM2)}`,
    placeOf(answers),
  ])
}

function requestCard(
  request: ApiProposalRequest,
  bundle: ProposalBundle,
  viewer: ProposalViewer,
): ProposalCardView {
  const clientName = bundle.clients[request.clientId]
  const title = requestName(readAnswers(request.answers))
  const facts = requestFacts(request, clientName)
  const isDeclined = request.outOfScope !== null
  const due = formatDate(request.responseDueOn)
  const actions: ProposalAction[] = [{ key: 'requestDetails', label: 'Ver pedido' }]
  if (viewer.isTeam && !isDeclined) {
    actions.push(
      { key: 'outOfScope', label: 'Fora do escopo' },
      { key: 'prepare', label: 'Preparar proposta', isPrimary: true },
    )
  }
  const waiting = viewer.isTeam
    ? `Entrega pendente: preparar a proposta · prazo: ${deadline(request.responseDueOn)}`
    : `Pedido em análise · a proposta chega até ${due}`
  return {
    id: request.id,
    segment: isDeclined ? PROPOSAL_SEGMENT.history : PROPOSAL_SEGMENT.open,
    tag: isDeclined ? 'outOfScope' : 'request',
    status: {
      text: request.outOfScope
        ? `Fora do escopo · respondido em ${formatDate(request.outOfScope.at)}`
        : waiting,
      isStrong: !isDeclined,
    },
    title,
    facts,
    price: null,
    notes: [`Pedido ${request.id} · enviado em ${formatDate(request.createdAt)}`],
    quote: request.outOfScope
      ? {
          label: viewer.isTeam ? 'Resposta enviada ao cliente' : 'Resposta da Limeira',
          text: request.outOfScope.message,
        }
      : null,
    steps: null,
    actions,
    searchText: joined([request.id, title, facts]),
  }
}

// ---------- Proposal cards ----------

type CardState = Pick<ProposalCardView, 'segment' | 'tag' | 'status' | 'actions'> &
  Partial<Pick<ProposalCardView, 'price' | 'notes' | 'quote' | 'steps'>>

const READ: ProposalAction = { key: 'read', label: 'Ver proposta' }

function pesterAction(proposal: ApiProposal): ProposalAction {
  return { key: 'pester', label: proposal.doNotPester ? 'Voltar a alertar' : 'Não importunar' }
}

function pesterNotes(proposal: ApiProposal): string[] {
  if (!proposal.doNotPester) return []
  return [
    `Não importunar desde ${formatDate(proposal.doNotPester.at)}: sem alertas sobre esta proposta, para o cliente e para a equipe. Ela apenas vence em ${formatDate(proposal.expiresOn)}.`,
  ]
}

function originNote(proposal: ApiProposal, viewer: ProposalViewer): string[] {
  const message = proposal.message ? `“${proposal.message}”` : null
  if (proposal.revision > 0) {
    return [joined([`Revisão ${revisionCode(proposal.revision)}`, message])]
  }
  const whose = viewer.isTeam ? 'ao pedido' : 'ao seu pedido'
  const origin = proposal.requestId ? `Em resposta ${whose} ${proposal.requestId}` : null
  const note = joined([origin, message])
  return note ? [note] : []
}

function awaitingText(proposal: ApiProposal, viewer: ProposalViewer): string {
  const due = deadline(proposal.expiresOn)
  if (viewer.canApprove) return `Aguardando sua aprovação · seu prazo: ${due}`
  return `Aguardando aprovação do ${viewer.isTeam ? 'cliente' : 'Master'} · prazo: ${due}`
}

function awaitingState(proposal: ApiProposal, viewer: ProposalViewer): CardState {
  const actions: ProposalAction[] = [READ]
  if (viewer.canApprove) {
    actions.push({ key: 'decide', label: 'Aprovar ou solicitar ajustes', isPrimary: true })
  }
  if (viewer.isTeam) actions.push(pesterAction(proposal))
  return {
    segment: PROPOSAL_SEGMENT.open,
    tag: 'awaiting',
    status: { text: awaitingText(proposal, viewer), isStrong: true },
    price: {
      prefix: 'Plano recomendado',
      plan: proposal.defaultPlan,
      total: formatCents(totalCents(proposal, proposal.defaultPlan)),
      suffix: '',
    },
    notes: [...originNote(proposal, viewer), ...(viewer.isTeam ? pesterNotes(proposal) : [])],
    actions,
  }
}

function revisionState(proposal: ApiProposal, viewer: ProposalViewer): CardState {
  const due = proposal.newVersionDueOn ?? proposal.expiresOn
  const askedAt = proposal.adjustments ? ` em ${formatDate(proposal.adjustments.at)}` : ''
  const actions: ProposalAction[] = [{ key: 'read', label: 'Ver proposta atual' }]
  if (viewer.isTeam) {
    actions.push(
      { key: 'revise', label: 'Preparar revisão', isPrimary: true },
      pesterAction(proposal),
    )
  }
  return {
    segment: PROPOSAL_SEGMENT.open,
    tag: 'revision',
    status: {
      text: viewer.isTeam
        ? `Entrega pendente: revisar a proposta · prazo: ${deadline(due)}`
        : `A Limeira envia a proposta revisada até ${formatDate(due)}`,
      isStrong: viewer.isTeam,
    },
    quote: proposal.adjustments
      ? {
          label: `${viewer.isTeam ? 'Ajustes pedidos pelo cliente' : 'Seu pedido de ajustes'}${askedAt}`,
          text: proposal.adjustments.reason,
        }
      : null,
    notes: viewer.isTeam
      ? [
          'A revisão substitui a proposta atual na Área do cliente, com nova validade.',
          ...pesterNotes(proposal),
        ]
      : ['Você recebe o aviso no sininho quando a revisão chegar.'],
    actions,
  }
}

function expiredState(proposal: ApiProposal, viewer: ProposalViewer): CardState {
  return {
    segment: PROPOSAL_SEGMENT.history,
    tag: 'expired',
    status: { text: `Expirada em ${formatDate(proposal.expiresOn)}`, isStrong: false },
    actions: viewer.isTeam
      ? [READ, { key: 'renew', label: 'Renovar validade', isPrimary: true }]
      : [{ key: 'askAgain', label: 'Pedir nova proposta' }],
  }
}

function approvedPrice(proposal: ApiProposal): ProposalCardView['price'] {
  if (!proposal.plan || proposal.valueCents === null) return null
  return {
    prefix: 'Plano',
    plan: proposal.plan,
    total: formatCents(proposal.valueCents),
    suffix: proposal.approvedAt ? `aprovada em ${formatDate(proposal.approvedAt)}` : '',
  }
}

/** Who still has to sign, by name. */
function pendingSigners(contract: ApiContract): string {
  return listPt(contract.signatories.filter((item) => !item.signedAt).map((item) => item.name))
}

function signatureStatus(contract: ApiContract, viewer: ProposalViewer): CardState['status'] {
  if (contract.changeRequest) {
    const at = formatDate(contract.changeRequest.at)
    return viewer.isTeam
      ? {
          text: `Entrega pendente: o cliente pediu alteração no contrato em ${at}. Reenvie o contrato corrigido.`,
          isStrong: true,
        }
      : {
          text: `Alteração no contrato pedida em ${at}. A Limeira reenvia o contrato corrigido para assinatura.`,
          isStrong: false,
        }
  }
  const due = contract.signatureDueOn ?? contract.sendDueOn
  return {
    text: `Aguardando a assinatura de ${pendingSigners(contract)} · prazo: ${deadline(due)}`,
    isStrong: viewer.isTeam ? contract.turn === 'limeira' : viewer.canApprove,
  }
}

function paymentStatus(contract: ApiContract, viewer: ProposalViewer): CardState['status'] {
  const first = contract.installments[0]
  const amount = first ? formatCents(first.valueCents) : ''
  const due = first?.charge ? ` · ${deadline(first.charge.dueOn)}` : ''
  return viewer.isTeam
    ? {
        text: `Aguardando o pagamento da 1ª parcela (${amount})${due}`,
        isStrong: contract.turn === 'limeira',
      }
    : { text: `Pagamento da 1ª parcela: ${amount}${due}`, isStrong: true }
}

function contractingStatus(contract: ApiContract, viewer: ProposalViewer): CardState['status'] {
  if (contract.stage === CONTRACT_STAGE.signature) return signatureStatus(contract, viewer)
  if (contract.stage === CONTRACT_STAGE.payment) return paymentStatus(contract, viewer)
  if (contract.stage === CONTRACT_STAGE.contract) {
    return viewer.isTeam
      ? {
          text: `Entrega pendente: enviar o contrato para assinatura · prazo: ${deadline(contract.sendDueOn)}`,
          isStrong: true,
        }
      : {
          text: `Aprovada. A Limeira envia o contrato para assinatura até ${formatDate(contract.sendDueOn)}`,
          isStrong: false,
        }
  }
  return viewer.isTeam
    ? { text: 'Entrega pendente: iniciar o projeto', isStrong: true }
    : { text: 'Pagamento recebido. A Limeira inicia o projeto em breve', isStrong: false }
}

function contractingSteps(contract: ApiContract | undefined): ProposalCardView['steps'] {
  const stage = contract?.stage ?? CONTRACT_STAGE.contract
  const percentage = contract?.installments[0]?.percentage
  const labels = [
    'Proposta aprovada',
    'Contrato assinado',
    percentage === undefined ? '1ª parcela paga' : `${percentage}% pagos`,
    'Projeto iniciado',
  ]
  const current = stage === CONTRACT_STAGE.payment ? 2 : stage === CONTRACT_STAGE.start ? 3 : 1
  return labels.map((label, index) => ({
    label,
    state: index < current ? 'done' : index === current ? 'current' : 'todo',
  }))
}

function contractingState(
  proposal: ApiProposal,
  contract: ApiContract | undefined,
  viewer: ProposalViewer,
): CardState {
  const file: ProposalAction | null = contract?.currentFileId
    ? { key: 'contract', label: 'Ver contrato', href: fileUrl(contract.currentFileId, true) }
    : null
  return {
    segment: PROPOSAL_SEGMENT.open,
    tag: 'contracting',
    status: contract
      ? contractingStatus(contract, viewer)
      : { text: 'Em contratação', isStrong: false },
    price: approvedPrice(proposal),
    steps: contractingSteps(contract),
    actions: [file ?? READ],
  }
}

function approvedState(
  proposal: ApiProposal,
  bundle: ProposalBundle,
  viewer: ProposalViewer,
): CardState {
  const cancelled = proposal.contractingCancelled
  if (cancelled) {
    return {
      segment: PROPOSAL_SEGMENT.history,
      tag: 'cancelled',
      status: { text: `Contratação cancelada em ${formatDate(cancelled.at)}`, isStrong: false },
      price: approvedPrice(proposal),
      notes: viewer.isTeam ? [`Motivo: ${cancelled.reason}`] : [],
      actions: [READ],
    }
  }
  if (!proposal.projectId) {
    return contractingState(proposal, bundle.contracts[proposal.id], viewer)
  }
  const approvedOn = proposal.approvedAt ? ` em ${formatDate(proposal.approvedAt)}` : ''
  return {
    segment: PROPOSAL_SEGMENT.history,
    tag: 'approved',
    status: { text: `Aprovada${approvedOn}`, isStrong: false },
    price: approvedPrice(proposal),
    actions: [{ key: 'openProject', label: 'Acompanhar projeto' }],
  }
}

function cardState(
  proposal: ApiProposal,
  bundle: ProposalBundle,
  viewer: ProposalViewer,
): CardState {
  if (proposal.effectiveStatus === PROPOSAL_STATUS.open) return awaitingState(proposal, viewer)
  if (proposal.effectiveStatus === PROPOSAL_STATUS.revision) return revisionState(proposal, viewer)
  if (proposal.effectiveStatus === PROPOSAL_STATUS.expired) return expiredState(proposal, viewer)
  return approvedState(proposal, bundle, viewer)
}

function proposalCard(
  proposal: ApiProposal,
  bundle: ProposalBundle,
  viewer: ProposalViewer,
): ProposalCardView {
  const clientName = bundle.clients[proposal.clientId]
  return {
    price: null,
    notes: [],
    quote: null,
    steps: null,
    ...cardState(proposal, bundle, viewer),
    id: proposal.id,
    title: proposal.worksite,
    facts: joined([clientName, formatArea(proposal.areaM2), proposal.location]),
    searchText: joined([proposal.id, proposal.worksite, proposal.location, clientName]),
  }
}

/** Requests without a proposal come first, then the proposals, newest first as the api sends them. */
export function buildProposalCards(
  bundle: ProposalBundle,
  viewer: ProposalViewer,
): ProposalCardView[] {
  return [
    ...bundle.requests
      .filter((request) => request.proposalId === null)
      .map((request) => requestCard(request, bundle, viewer)),
    ...bundle.proposals.map((proposal) => proposalCard(proposal, bundle, viewer)),
  ]
}

// ---------- Reader and decision ----------

function planOptions(proposal: ApiProposal): PlanOption[] {
  return Object.values(PLAN).map((plan) => ({
    plan,
    includes: PLAN_INCLUDES[plan],
    total: formatCents(totalCents(proposal, plan)),
    pricePerM2: formatCents(proposal.pricePerM2Cents[PRICE_KEY[plan]]),
    isRecommended: plan === proposal.defaultPlan,
  }))
}

function installmentsText(percentages: number[]): string {
  const parts = percentages.map((value, index) =>
    joinWords(`${value}%`, INSTALLMENT_MILESTONES[index]),
  )
  return `Pagamento em ${countLabel(percentages.length, 'parcela', 'parcelas')}: ${listPt(parts)}.`
}

const joinWords = (...words: (string | undefined)[]): string => words.filter(Boolean).join(' ')

export function buildProposalReader(
  bundle: ProposalBundle,
  viewer: ProposalViewer,
  proposalId: string,
): ProposalReaderView | null {
  const proposal = bundle.proposals.find((item) => item.id === proposalId)
  if (!proposal) return null
  const isOpen = proposal.effectiveStatus === PROPOSAL_STATUS.open
  const version = proposal.revision > 0 ? ` · revisão ${revisionCode(proposal.revision)}` : ''
  return {
    id: proposal.id,
    title: proposal.worksite,
    subtitle: isOpen
      ? `Proposta · ${deadline(proposal.expiresOn)}${version}`
      : `Proposta ${proposal.id}${version}`,
    pageUrl: proposal.htmlFileId ? fileUrl(proposal.htmlFileId, true) : null,
    canDecide: isOpen && viewer.canApprove,
    canApprove: viewer.canApprove,
    facts: [
      { label: 'Obra', value: proposal.worksite },
      { label: 'Local', value: proposal.location },
      { label: 'Área de projeto', value: formatArea(proposal.areaM2) },
      { label: 'Emitida em', value: formatDate(proposal.issuedOn) },
      { label: 'Válida até', value: formatDate(proposal.expiresOn) },
    ],
    plans: planOptions(proposal),
    message: proposal.message,
    installmentsText: installmentsText(bundle.rules.installmentPercentages),
  }
}

export function buildProposalDecision(
  bundle: ProposalBundle,
  viewer: ProposalViewer,
  proposalId: string,
): ProposalDecision | null {
  const proposal = bundle.proposals.find((item) => item.id === proposalId)
  if (!proposal) return null
  const first = bundle.rules.installmentPercentages[0]
  return {
    id: proposal.id,
    title: `Proposta — ${proposal.worksite}`,
    context: `${formatArea(proposal.areaM2)} · válida até ${deadline(proposal.expiresOn)}. Confira o escopo, o preço e as condições contratuais antes do aceite.`,
    review: [
      'A escolha do plano e a aprovação formalizam a opção comercial. Consulte a proposta completa, inclusive limites do escopo e entregáveis.',
      `Depois de aprovar, a Limeira envia o contrato para assinatura. Assinado, a 1ª parcela (${first}%) é cobrada, e o projeto começa após o pagamento.`,
    ],
    canApprove: viewer.canApprove,
    plans: planOptions(proposal),
    recommendedPlan: proposal.defaultPlan,
  }
}

// ---------- Request details ----------

export function buildRequestDetails(
  bundle: ProposalBundle,
  requestId: string,
): RequestDetails | null {
  const request = bundle.requests.find((item) => item.id === requestId)
  if (!request) return null
  const answers = readAnswers(request.answers)
  const extras = [
    { label: 'Observações', value: answers.notes },
    { label: 'Arquivos citados', value: answers.files.join(', ') },
  ]
  const rows = [
    ...summaryRows(answers, request.disciplines, request.files.length),
    ...extras.map((row) => ({ ...row, step: 5 })),
  ]
  return {
    id: request.id,
    title: `${requestName(answers)} — ${request.id}`,
    subtitle: joined([
      bundle.clients[request.clientId],
      `enviado em ${formatDate(request.createdAt)}`,
      `resposta até ${formatDate(request.responseDueOn)}`,
    ]),
    sentence: answers.kind ? requestSentence(answers, request.disciplines) : '',
    rows: rows.filter((row) => row.value),
    mapsHref: mapsHref(answers.mapsLink),
    files: request.files.map((file) => ({ ...file, href: fileUrl(file.id, true) })),
    reply: request.outOfScope?.message ?? null,
  }
}
