import type { Discipline, Plan } from '@constants/phase.constants'
import type { ContractStage, InstallmentStatus, ProposalStatus } from '@constants/status.constants'

export type PricePerM2Cents = Record<Plan, number>

/** `ProposalResponse`. */
export interface Proposal {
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
  pricePerM2Cents: PricePerM2Cents
  revision: string
  status: ProposalStatus
  /** Same as `status`, but `expired` once the validity ended. */
  effectiveStatus: ProposalStatus
  plan: Plan | null
  valueCents: number | null
  approvedAt: string | null
  approvalNotes: string
  adjustments: { notes: string; requestedAt: string; requestedBy: string } | null
  newVersionDueOn: string | null
  doNotPester: boolean
  contractingCancelled: boolean
  projectId: string | null
  clientName?: string
}

export interface ProposalRequestAnswers {
  name: string
  kind: string
  parking: string
  floors: number
  standard: string
  items: string[]
  installations: string[]
  landOwnership: 'own' | 'search'
  address: string
  landAreaM2: number | null
  existingBuilding: 'yes' | 'no'
  demolition: string
  timing: string
  notes: string
  files: string[]
}

export interface ProposalRequest {
  id: string
  clientId: string
  clientName: string
  createdAt: string
  createdBy: string
  disciplines: Discipline[]
  answers: ProposalRequestAnswers
  proposalId: string | null
  outOfScope: { reason: string; at: string } | null
  responseDueOn: string
}

export interface ProposalRequestInput {
  answers: ProposalRequestAnswers
  disciplines: Discipline[]
}

export interface Signatory {
  id: string
  name: string
  email: string
  side: 'limeira' | 'client'
  signedAt: string | null
  valid: boolean
}

export interface Receipt {
  id: string
  fileName: string
  sentAt: string
  status: 'sent' | 'confirmed' | 'returned'
  returnReason: string
}

export interface Installment {
  n: number
  percentage: number
  valueCents: number
  milestone: string
  status: InstallmentStatus
  releasedAt: string | null
  dueOn: string | null
  paidAt: string | null
  method: 'pix' | 'boleto' | null
  charge: { id: string; pix: string; boleto: string } | null
  receipts: Receipt[]
}

export interface Contract {
  proposalId: string
  valueCents: number
  stage: ContractStage
  turn: 'limeira' | 'client'
  sendDueOn: string | null
  sentAt: string | null
  signatureDueOn: string | null
  signedAt: string | null
  changeRequest: { text: string; requestedAt: string } | null
  currentVersion: number
  fileName: string
  signatories: Signatory[]
  installments: Installment[]
}

export interface ProposalAdjustmentInput {
  notes: string
}

export interface ProposalApprovalInput {
  plan: Plan
  notes: string
}

export interface ProposalIssueInput {
  requestId: string
  areaM2: number
  validityDays: number
  pricePerM2Cents: PricePerM2Cents
  defaultPlan: Plan
}
