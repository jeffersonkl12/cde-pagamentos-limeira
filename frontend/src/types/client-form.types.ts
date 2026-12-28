import type { NewMaster } from '@constants/client.constants'

export type ClientField =
  | 'cnpj'
  | 'legalName'
  | 'tradeName'
  | 'city'
  | 'emailDomain'
  | 'masterName'
  | 'masterEmail'

/** The first thing wrong with a form: what to say and which field to go back to. */
export interface FormProblem {
  message: string
  field: ClientField | null
}

export interface CompanyValues {
  legalName: string
  tradeName: string
  city: string
  emailDomain: string
}

export interface PersonValues {
  name: string
  email: string
  phone: string
}

export interface NewClientValues extends CompanyValues {
  cnpj: string
  master: PersonValues
}

export interface ClientEditValues extends CompanyValues {
  removedIds: string[]
  newMaster: NewMaster
  existingId: string
  person: PersonValues
}
