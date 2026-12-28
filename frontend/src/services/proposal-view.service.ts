import { http } from '@boot/http.boot'
import type { Discipline, Plan } from '@constants/phase.constants'
import { SUGGESTED_OCCUPANCY } from '@constants/proposal.constants'
import type {
  ApiContract,
  ApiProposal,
  ApiProposalRequest,
  ApiRules,
  ProposalBundle,
  ProposalPricing,
} from '@typings/proposal-view.types'
import { uploadFile } from './file-upload.service'
import { fetchAllPages } from './pagination.service'
import { isAwaitingContracting } from './proposal-card.service'
import { placeOf, readAnswers, requestName } from './request-answers.service'

const KNOWN_PLACES_SHOWN = 4

async function get<T>(path: string): Promise<T> {
  const { data } = await http.get<T>(path)
  return data
}

const proposalPath = (id: string): string => `/proposals/${encodeURIComponent(id)}`
const requestPath = (id: string): string => `/proposal-requests/${encodeURIComponent(id)}`

/** Everything the proposals area shows. Only Limeira may list the clients, to name them. */
export async function fetchProposalBundle(withClientNames: boolean): Promise<ProposalBundle> {
  const [proposals, requests, rules, clients] = await Promise.all([
    fetchAllPages<ApiProposal>('/proposals'),
    fetchAllPages<ApiProposalRequest>('/proposal-requests'),
    fetchRules(),
    withClientNames ? fetchAllPages<{ id: string; tradeName: string }>('/clients') : [],
  ])
  const contracting = await Promise.all(
    proposals
      .filter(isAwaitingContracting)
      .map((proposal) => get<ApiContract>(`${proposalPath(proposal.id)}/contract`)),
  )
  return {
    proposals,
    requests,
    rules,
    contracts: Object.fromEntries(contracting.map((contract) => [contract.proposalId, contract])),
    clients: Object.fromEntries(clients.map((client) => [client.id, client.tradeName])),
  }
}

/** Opens the contracting; the value is computed by the api. */
export async function approveProposal(id: string, plan: Plan, notes: string): Promise<ApiContract> {
  const { data } = await http.post<ApiContract>(`${proposalPath(id)}/approve`, {
    plan,
    notes: notes || undefined,
  })
  return data
}

export async function requestAdjustments(id: string, reason: string): Promise<ApiProposal> {
  const { data } = await http.post<ApiProposal>(`${proposalPath(id)}/request-adjustments`, {
    reason,
  })
  return data
}

export async function renewProposal(
  id: string,
  days: number,
  message: string,
): Promise<ApiProposal> {
  const { data } = await http.post<ApiProposal>(`${proposalPath(id)}/renew`, {
    days,
    message: message || undefined,
  })
  return data
}

export async function setDoNotPester(id: string, active: boolean): Promise<void> {
  await http.put(`${proposalPath(id)}/do-not-pester`, { active })
}

export async function declineRequest(id: string, message: string): Promise<void> {
  await http.post(`${requestPath(id)}/out-of-scope`, { message })
}

/** The files go first, one at a time; the api drops those no request ever took. */
export async function createProposalRequest(
  disciplines: Discipline[],
  answers: object,
  files: File[],
): Promise<ApiProposalRequest> {
  const fileIds: string[] = []
  for (const file of files) {
    fileIds.push(await uploadFile({ purpose: 'request_attachment' }, file))
  }
  const { data } = await http.post<ApiProposalRequest>('/proposal-requests', {
    disciplines,
    answers,
    fileIds,
  })
  return data
}

/** A few places where this client already builds with Limeira, to pick from. */
export async function fetchKnownPlaces(): Promise<string[]> {
  const results = await Promise.allSettled([
    fetchAllPages<{ location: string }>('/projects'),
    fetchAllPages<{ location: string }>('/proposals'),
  ])
  const places = results.flatMap((result) =>
    result.status === 'fulfilled' ? result.value.map((item) => item.location) : [],
  )
  return [...new Set(places.filter(Boolean))].slice(0, KNOWN_PLACES_SHOWN)
}

export function fetchRules(): Promise<ApiRules> {
  return get<ApiRules>('/rules')
}

function pricingBody(pricing: ProposalPricing) {
  const { Lite, Full, Ultra } = pricing.pricePerM2Cents
  return {
    areaM2: pricing.areaM2,
    validityDays: pricing.validityDays,
    defaultPlan: pricing.defaultPlan,
    pricePerM2Cents: { lite: Lite, full: Full, ultra: Ultra },
  }
}

/** The area suggested for a request: part of the land, times the floors. */
export function suggestedArea(request: ApiProposalRequest): number | undefined {
  const { landAreaM2, floors } = readAnswers(request.answers)
  if (!landAreaM2) return undefined
  return Math.round(landAreaM2 * SUGGESTED_OCCUPANCY * Math.max(1, floors ?? 1))
}

/** Turns a request into a proposal, taking the name and the place from what the client answered. */
export async function issueProposal(
  request: ApiProposalRequest,
  pricing: ProposalPricing,
): Promise<void> {
  const answers = readAnswers(request.answers)
  await http.post('/proposals', {
    ...pricingBody(pricing),
    clientId: request.clientId,
    requestId: request.id,
    worksite: requestName(answers),
    location: placeOf(answers) || 'A definir',
  })
}

/** A new version; what changed is also the message the client reads. */
export async function reviseProposal(
  id: string,
  pricing: ProposalPricing,
  changes: string,
): Promise<void> {
  await http.post(`${proposalPath(id)}/revisions`, {
    ...pricingBody(pricing),
    changes,
    message: changes,
  })
}
