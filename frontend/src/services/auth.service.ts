import { ROLE_LABEL } from '@constants/access.constants'
import { ApiError } from '@services/error.service'
import { clone, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import { defaultPreferences } from '@services/mocks/people.mock'
import { findMockUser, requireMockUser, setMockUser } from '@services/mocks/session.mock'
import type { DemoAccount, LoginInput, Me, NotificationPreferences } from '@typings/auth.types'
import type { Person } from '@typings/people.types'

const preferences = new Map<string, NotificationPreferences>()

function toMe(person: Person): Me {
  const client = db.clients.find((item) => item.id === person.clientId)
  return {
    id: person.id,
    side: person.side,
    role: person.role,
    name: person.name,
    email: person.email,
    phone: person.phone,
    professionalRegistration: person.professionalRegistration,
    canAddPeople: person.canAddPeople,
    notificationPreferences: preferences.get(person.id) ?? defaultPreferences,
    client: client ? { id: client.id, tradeName: client.tradeName } : null,
  }
}

export async function login(input: LoginInput): Promise<Me> {
  await wait()
  const person = db.users.find(
    (item) => item.email.toLowerCase() === input.email.trim().toLowerCase() && item.active,
  )
  if (!person || !input.password || !person.hasPassword) {
    throw new ApiError('invalid_credentials', 'E-mail ou senha incorretos.')
  }
  setMockUser(person.id)
  return toMe(person)
}

export async function logout(): Promise<void> {
  await wait(80)
  setMockUser(null)
}

/** `GET /auth/me`: who is signed in, or nobody. */
export async function fetchMe(): Promise<Me | null> {
  const person = findMockUser()
  return person ? toMe(person) : null
}

/** `POST /auth/password`: sets the password from an invitation link and signs the person in. */
export async function setPassword(token: string, password: string): Promise<Me> {
  await wait()
  if (!token) throw new ApiError('invalid_token', 'O link expirou. Peça um novo convite.')
  if (password.length < 10)
    throw new ApiError('weak_password', 'A senha precisa ter ao menos 10 caracteres.')
  const person = db.users.find((item) => item.invitationPending) ?? requireMockUser()
  person.hasPassword = true
  person.invitationPending = false
  setMockUser(person.id)
  return toMe(person)
}

/** `POST /auth/forgot`: always answers the same, so nobody can discover which e-mails exist. */
export async function requestPasswordReset(_email: string): Promise<void> {
  await wait()
}

export async function updateProfile(input: { phone: string }): Promise<Me> {
  await wait()
  const person = requireMockUser()
  person.phone = input.phone
  return toMe(person)
}

export async function updatePreferences(next: NotificationPreferences): Promise<Me> {
  await wait(120)
  const person = requireMockUser()
  preferences.set(person.id, clone(next))
  return toMe(person)
}

/** Mock only: the profiles the demo login offers. */
export function listDemoAccounts(): DemoAccount[] {
  const picks: [string, string][] = [
    ['u-ana', 'Aprova etapas e propostas, coordena o Jardim Oceânico'],
    ['u-carlos', 'Coordena o Alvorada e só acompanha o resto'],
    ['u-bruno', 'Cuida de propostas e pagamentos'],
    ['u-marcos', 'Só acompanha, sem valores'],
    ['s-pedro', 'Vê tudo: clientes, projetos e financeiro'],
    ['s-rafael', 'Coordena o Alvorada'],
  ]
  return picks.flatMap(([id, hint]) => {
    const person = db.users.find((item) => item.id === id)
    if (!person) return []
    return [
      {
        email: person.email,
        name: person.name,
        side: person.side,
        roleLabel: ROLE_LABEL[person.side][person.role] ?? person.role,
        hint,
      },
    ]
  })
}
