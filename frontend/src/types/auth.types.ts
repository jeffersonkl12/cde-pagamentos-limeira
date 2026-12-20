import type { Side, UserRole } from '@constants/access.constants'

export interface NotificationPreferences {
  email: boolean
  whats: boolean
  pend: boolean
  rev: boolean
  resp: boolean
}

/** `GET /auth/me`. */
export interface Me {
  id: string
  side: Side
  role: UserRole
  name: string
  email: string
  phone: string
  professionalRegistration: string
  canAddPeople: boolean
  notificationPreferences: NotificationPreferences
  client: { id: string; tradeName: string } | null
}

export interface LoginInput {
  email: string
  password: string
}

/** A demo profile offered by the mocked login screen only. */
export interface DemoAccount {
  email: string
  name: string
  side: Side
  roleLabel: string
  hint: string
}
