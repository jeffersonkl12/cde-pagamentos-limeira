import type { Side, UserRole } from '@constants/access.constants'

export interface NotificationPreferences {
  email: boolean
  whats: boolean
  pend: boolean
  rev: boolean
  resp: boolean
}

export interface MfaStatus {
  enabled: boolean
  mandatory: boolean
  /** The grace period is over: the api refuses everything until the second factor is set up. */
  setupRequired: boolean
  graceEndsAt: string | null
}

/** The signed-in person, as the screens use it. */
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
  client: { id: string; tradeName: string; emailDomain: string } | null
  mfa: MfaStatus
}

/** `MeResponse` of the api: what a person never filled in comes as `null` or is missing. */
export type MeResponse = Omit<
  Me,
  'phone' | 'professionalRegistration' | 'notificationPreferences'
> & {
  phone: string | null
  professionalRegistration: string | null
  notificationPreferences: Partial<NotificationPreferences>
}

/** The password was right and a second factor is set up: no session until this is answered. */
export interface MfaChallenge {
  mfaRequired: true
  challenge: string
  expiresAt: string
}

/** A second factor being set up: it counts only after a code from the app confirms it. */
export interface MfaSetup {
  /** Base32, for typing into the authenticator app. */
  secret: string
  /** The `otpauth://` link an authenticator app on the same device opens. */
  otpauthUri: string
}

export type SignInResult = Me | MfaChallenge

export type MfaAnswer = { code: string } | { recoveryCode: string }

export interface LoginInput {
  email: string
  password: string
}
