import type { Discipline, Plan } from '@constants/phase.constants'
import type { ContractStage, ProposalStatus } from '@constants/status.constants'
import type { RequestSummaryRow } from '@typings/request.types'

/** `ProposalResponse` of the api. */
export interface ApiProposal {
  id: string
  clientId: string
  requestId: string | null
  worksite: string
  location: string
  areaM2: number
  issuedOn: string
  validityDays: number
  expiresOn: string
  defaultPlan: Plan
  pricePerM2Cents: { lite: number; full: number; ultra: number }
  /** 0 is the original issue. */
  revision: number
  effectiveStatus: ProposalStatus
  plan: Plan | null
  valueCents: number | null
  approvedAt: string | null
  adjustments: { reason: string; at: string } | null
  newVersionDueOn: string | null
  doNotPester: { at: string; by: string } | null
  contractingCancelled: { at: string; by: string; reason: string } | null
  projectId: string | null
  htmlFileId: string | null
  message: string | null
}

/** `ProposalRequestResponse`; `answers` is kept by the api as the form sent it. */
export interface ApiProposalRequest {
  id: string
  clientId: string
  createdAt: string
  disciplines: Discipline[]
  answers: Record<string, unknown>
  proposalId: string | null
  outOfScope: { at: string; message: string } | null
  responseDueOn: string
  files: { id: string; name: string }[]
}

/** The parts of `ContractResponse` these screens read. */
export interface ApiContract {
  proposalId: string
  stage: ContractStage
  turn: 'client' | 'limeira' | null
  sendDueOn: string
  signatureDueOn: string | null
  changeRequest: { at: string; text: string } | null
  currentFileId: string | null
  signatories: { name: string; signedAt: string | null }[]
  installments: {
    percentage: number
    valueCents: number
    charge: { dueOn: string } | null
  }[]
}

/** The parts of `GET /rules` these screens read, so the portal keeps no copy (spec RN-PRZ-06). */
export interface ApiRules {
  installmentPercentages: number[]
  requestAttachmentLimit: number
}

export interface ProposalBundle {
  proposals: ApiProposal[]
  requests: ApiProposalRequest[]
  /** Only for approved proposals still being contracted, by proposal id. */
  contracts: Record<string, ApiContract>
  /** Trade names by client id; filled only for Limeira. */
  clients: Record<string, string>
  rules: ApiRules
}

/** Who is looking: it decides the texts and the actions. */
export interface ProposalViewer {
  isTeam: boolean
  /** The client master, the only one who approves or asks for adjustments. */
  canApprove: boolean
}

export type ProposalSegment = 'open' | 'history'

export type ProposalTag =
  | 'request'
  | 'awaiting'
  | 'revision'
  | 'contracting'
  | 'approved'
  | 'cancelled'
  | 'expired'
  | 'outOfScope'

export type ProposalActionKey =
  | 'read'
  | 'decide'
  | 'revise'
  | 'renew'
  | 'askAgain'
  | 'openProject'
  | 'contract'
  | 'requestDetails'
  | 'outOfScope'
  | 'prepare'
  | 'pester'

export interface ProposalAction {
  key: ProposalActionKey
  label: string
  isPrimary?: boolean
  /** A file the action opens in a new tab, instead of an event. */
  href?: string
}

export interface ProposalCardView {
  id: string
  segment: ProposalSegment
  tag: ProposalTag
  status: { text: string; isStrong: boolean }
  title: string
  facts: string
  price: { prefix: string; plan: Plan; total: string; suffix: string } | null
  notes: string[]
  quote: { label: string; text: string } | null
  /** The contracting track; null outside the contracting. */
  steps: { label: string; state: 'done' | 'current' | 'todo' }[] | null
  actions: ProposalAction[]
  searchText: string
}

export interface PlanOption {
  plan: Plan
  includes: string
  total: string
  pricePerM2: string
  isRecommended: boolean
}

export interface ProposalReaderView {
  id: string
  title: string
  subtitle: string
  /** The page Limeira attached; without it the portal shows the summary. */
  pageUrl: string | null
  canDecide: boolean
  canApprove: boolean
  facts: { label: string; value: string }[]
  plans: PlanOption[]
  message: string | null
  installmentsText: string
}

export interface ProposalDecision {
  id: string
  title: string
  context: string
  review: string[]
  canApprove: boolean
  plans: PlanOption[]
  recommendedPlan: Plan
}

export interface ProposalPricing {
  areaM2: number
  validityDays: number
  defaultPlan: Plan
  pricePerM2Cents: { Lite: number; Full: number; Ultra: number }
}

export interface RequestDetails {
  id: string
  title: string
  subtitle: string
  sentence: string
  rows: RequestSummaryRow[]
  mapsHref: string
  files: { id: string; name: string; href: string }[]
  reply: string | null
}
