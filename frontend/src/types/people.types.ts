import type { Side, UserRole } from '@constants/access.constants'

export interface Client {
  id: string
  cnpj: string
  legalName: string
  tradeName: string
  city: string
  emailDomain: string
  since: string
  active: boolean
}

/** A person with an account (`UserResponse`). */
export interface Person {
  id: string
  side: Side
  clientId: string | null
  name: string
  email: string
  phone: string
  role: UserRole
  active: boolean
  canAddPeople: boolean
  professionalRegistration: string
  hasPassword: boolean
  invitationPending: boolean
}

/** A Limeira architect or engineer who signs documents and has no account. */
export interface Designer {
  id: string
  name: string
  formation: string
  professionalRegistration: string
  active: boolean
}

/** Who is acting: the part of a person that decides what they may see and do. */
export type Actor = Pick<Person, 'id' | 'side' | 'role' | 'name' | 'clientId' | 'canAddPeople'>
