import type { UserRole } from '@constants/access.constants'
import type { BoardProject } from './project-board.types'

/** `ClientResponse` of the api. */
export interface ApiClient {
  id: string
  cnpj: string
  legalName: string
  tradeName: string
  city: string | null
  emailDomain: string
  since: string
  version: number
}

/** `UserResponse` of the api: a person of a client or of Limeira. */
export interface ApiUser {
  id: string
  name: string
  email: string
  phone: string | null
  role: UserRole
  active: boolean
  canAddPeople: boolean
  professionalRegistration: string | null
  invitationPending: boolean
  version: number
}

export interface NewPersonBody {
  name: string
  email: string
  phone?: string
}

export interface CreateClientBody {
  cnpj: string
  legalName: string
  tradeName: string
  city: string
  emailDomain: string
  master: NewPersonBody
}

export interface UpdateClientBody {
  legalName: string
  tradeName: string
  city: string
  emailDomain: string
}

/** The parts of `GET /finance/milestones` the client list reads. */
export interface ApiMilestone {
  clientId: string
  projectId: string | null
  n: number
  valueCents: number
  status: string
  releasedAt: string | null
}

export type ClientTag = 'deliveries' | 'client' | 'paused' | 'proposal' | 'payment'

export interface ClientIndicator {
  text: string
  tone: 'plain' | 'strong' | 'alert'
}

/** A request or a proposal inside a client's card. */
export interface ClientProposalItem {
  id: string
  kind: 'request' | 'proposal'
  status: string
  title: string
  detail: string
  price: { label: string; plan: string; total: string } | null
  isOpen: boolean
}

/** One company of the list, with everything its card shows. */
export interface ClientSummary {
  id: string
  tradeName: string
  caption: string
  indicators: ClientIndicator[]
  master: { name: string; contact: string } | null
  totalValue: string
  contractCount: string
  deliveries: number
  awaiting: number
  requestCount: number
  requestLines: string[]
  openProposalCount: number
  contractingCount: number
  contractingLines: string[]
  pausedCount: number
  pendingPayment: string | null
  paymentLines: string[]
  projects: BoardProject[]
  proposals: ClientProposalItem[]
  /** Proposals and requests still open, for the link to the proposals area. */
  openItemCount: number
  tags: ClientTag[]
  searchText: string
}

export interface NewClientPersonBody extends NewPersonBody {
  role: UserRole
  canAddPeople: boolean
}

export interface PersonChanges {
  name?: string
  phone?: string
  role?: UserRole
  active?: boolean
  canAddPeople?: boolean
}

/** `DesignerResponse` of the api: signs documents and has no account. */
export interface ApiDesigner {
  id: string
  name: string
  training: string
  registration: string
  email: string | null
  active: boolean
  version: number
}

export interface NewStaffBody extends NewPersonBody {
  role: UserRole
  canAddPeople: boolean
  professionalRegistration?: string
}

export interface StaffChanges extends PersonChanges {
  /** An empty text clears it. */
  professionalRegistration?: string
}

export interface NewDesignerBody {
  name: string
  training: string
  registration: string
  email?: string
}

export interface DesignerChanges {
  registration?: string
  active?: boolean
}
