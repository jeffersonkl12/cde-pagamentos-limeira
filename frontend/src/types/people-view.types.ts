import type { ProjectRole, UserRole } from '@constants/access.constants'
import type { Discipline } from '@constants/phase.constants'

export type PersonChipTone = 'master' | 'manager' | 'finance' | 'staff' | 'designer'

/** One person of a list, with what their row shows. */
export interface PersonRowView {
  id: string
  name: string
  email: string
  summary: string
  chip: { label: string; tone: PersonChipTone }
  isPending: boolean
  isMe: boolean
}

/** What a person may do in one project; `none` is "Sem acesso". */
export type RoleMark = ProjectRole | 'none'

export interface PersonForm {
  name: string
  email: string
  phone: string
  role: UserRole
  canAddPeople: boolean
  marks: Record<string, RoleMark>
}

export interface PersonProblem {
  field: 'name' | 'email' | 'registration' | null
  message: string
}

export interface RoleOption {
  value: UserRole
  label: string
  description: string
  disabled: boolean
}

/** One project in the editor of a client person. */
export interface ProjectChoice {
  id: string
  worksite: string
  location: string
  /** The coordinator, when it is someone else. */
  otherCoordinator: string | null
  hasNoCoordinator: boolean
  /** The person coordinates it today: only naming someone else takes that away. */
  isCoordinator: boolean
}

export interface StaffForm {
  name: string
  email: string
  phone: string
  role: UserRole
  canAddPeople: boolean
  registration: string
}

export interface DesignerForm {
  name: string
  training: string
  email: string
  registration: string
}

export interface AuthorOption {
  id: string
  name: string
}

/** One choice of a project card: the coordination or the author of a discipline. */
export interface AssignmentField {
  /** `coord`, or the discipline. */
  key: 'coord' | Discipline
  label: string
  currentId: string
  currentName: string
  options: AuthorOption[]
}

export interface AssignmentView {
  id: string
  worksite: string
  caption: string
  fields: AssignmentField[]
}
