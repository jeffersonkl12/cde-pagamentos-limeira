import { http } from '@boot/http.boot'
import { ApiError, getErrorCode } from '@services/error.service'
import { setMockActor } from '@services/mocks/session.mock'
import { toActor } from '@services/permission.service'
import type {
  LoginInput,
  Me,
  MeResponse,
  MfaAnswer,
  MfaChallenge,
  MfaSetup,
  NotificationPreferences,
  SignInResult,
} from '@typings/auth.types'

// A preference nobody has chosen yet is shown as on (docs/SUPOSICOES.md, S-80).
const UNSET_PREFERENCES: NotificationPreferences = {
  email: true,
  whats: true,
  pend: true,
  rev: true,
  resp: true,
}

// A 200 is not proof of a person: if the proxy loses the api, its paths can answer with the portal page.
function isPerson(body: unknown): boolean {
  return typeof body === 'object' && body !== null && 'id' in body && 'role' in body
}

/** Every answer that says who is signed in goes through here, so the mocked screens see that person. */
function toSignedInPerson(body: MeResponse): Me {
  if (!isPerson(body)) {
    throw new ApiError(
      'invalid_response',
      'Não foi possível falar com o servidor. Tente novamente em instantes.',
    )
  }
  const me: Me = {
    ...body,
    phone: body.phone ?? '',
    professionalRegistration: body.professionalRegistration ?? '',
    notificationPreferences: { ...UNSET_PREFERENCES, ...body.notificationPreferences },
  }
  setMockActor(toActor(me))
  return me
}

function toSignInResult(body: MeResponse | MfaChallenge): SignInResult {
  return 'mfaRequired' in body ? body : toSignedInPerson(body)
}

/** `POST /auth/login`. */
export async function login(input: LoginInput): Promise<SignInResult> {
  const { data } = await http.post<MeResponse | MfaChallenge>('/auth/login', input)
  return toSignInResult(data)
}

/** `POST /auth/mfa/verify`: the second step of a sign-in. */
export async function verifyMfa(challenge: string, answer: MfaAnswer): Promise<Me> {
  const { data } = await http.post<MeResponse>('/auth/mfa/verify', { challenge, ...answer })
  return toSignedInPerson(data)
}

/** `POST /auth/mfa/setup`: a new secret, replacing any that was not confirmed. */
export async function beginMfaSetup(): Promise<MfaSetup> {
  const { data } = await http.post<MfaSetup>('/auth/mfa/setup')
  return data
}

/** `POST /auth/mfa/confirm`: turns the factor on; the recovery codes come only in this answer. */
export async function confirmMfaSetup(code: string): Promise<string[]> {
  const { data } = await http.post<{ recoveryCodes: string[] }>('/auth/mfa/confirm', { code })
  return data.recoveryCodes
}

/** `POST /auth/mfa/recovery-codes`: a new set; the previous codes stop working. */
export async function regenerateRecoveryCodes(code: string): Promise<string[]> {
  const { data } = await http.post<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes', {
    code,
  })
  return data.recoveryCodes
}

/** `POST /auth/mfa/disable`: only for roles the rule does not oblige. */
export async function disableMfa(password: string, code: string): Promise<void> {
  try {
    await http.post('/auth/mfa/disable', { password, code })
  } catch (error) {
    if (getErrorCode(error) !== 'invalid_mfa_code') throw error
    // The api answers the same for a wrong password and a wrong code.
    throw new ApiError('invalid_mfa_code', 'Senha ou código incorreto.')
  }
}

/** `POST /auth/logout`. A session that is already gone counts as signed out. */
export async function logout(): Promise<void> {
  try {
    await http.post('/auth/logout')
  } catch (error) {
    if (getErrorCode(error) !== 'unauthenticated') throw error
  }
  setMockActor(null)
}

/** `GET /auth/me`: who is signed in, or nobody. */
export async function fetchMe(): Promise<Me | null> {
  try {
    const { data } = await http.get<MeResponse>('/auth/me')
    return toSignedInPerson(data)
  } catch (error) {
    if (getErrorCode(error) === 'unauthenticated') return null
    throw error
  }
}

/** `POST /auth/password`: sets the password from an invitation link and signs the person in. */
export async function setPassword(token: string, password: string): Promise<SignInResult> {
  const { data } = await http.post<MeResponse | MfaChallenge>('/auth/password', { token, password })
  return toSignInResult(data)
}

/** `POST /auth/forgot`: always answers the same, so nobody can discover which e-mails exist. */
export async function requestPasswordReset(email: string): Promise<void> {
  await http.post('/auth/forgot', { email })
}

/** `PATCH /me/preferences`. */
export async function updateProfile(input: { phone: string }): Promise<Me> {
  const { data } = await http.patch<MeResponse>('/me/preferences', input)
  return toSignedInPerson(data)
}

/** `PATCH /me/preferences`. */
export async function updatePreferences(next: NotificationPreferences): Promise<Me> {
  const { data } = await http.patch<MeResponse>('/me/preferences', {
    notificationPreferences: next,
  })
  return toSignedInPerson(data)
}
