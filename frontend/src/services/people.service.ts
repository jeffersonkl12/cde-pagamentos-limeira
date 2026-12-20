import { type ProjectRole, SIDE } from '@constants/access.constants'
import { ApiError } from '@services/error.service'
import { clone, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import type { Designer, Person, PersonInput, PersonWithAccess } from '@typings/people.types'
import { newId } from '@utils/format.utils'

function withAccess(person: Person): PersonWithAccess {
  const projectRoles: Record<string, ProjectRole> = {}
  for (const project of db.projects) {
    const assignment = project.assignments.find((item) => item.userId === person.id)
    if (assignment) projectRoles[project.id] = assignment.role
  }
  return { ...person, projectRoles }
}

/** `GET /clients/{clientId}/people`. */
export async function fetchPeople(clientId: string): Promise<PersonWithAccess[]> {
  await wait()
  return clone(db.users.filter((item) => item.clientId === clientId).map(withAccess))
}

/** `GET /staff`. */
export async function fetchStaff(): Promise<PersonWithAccess[]> {
  await wait()
  return clone(db.users.filter((item) => item.side === SIDE.limeira).map(withAccess))
}

/** `GET /designers`. */
export async function fetchDesigners(): Promise<Designer[]> {
  await wait(120)
  return clone(db.designers)
}

function assertEmailDomain(clientId: string | null, email: string): void {
  if (!clientId) return
  const client = db.clients.find((item) => item.id === clientId)
  if (client && !email.toLowerCase().endsWith(`@${client.emailDomain}`)) {
    throw new ApiError('email_domain_mismatch', `Use um e-mail @${client.emailDomain}.`)
  }
}

/** `POST /clients/{clientId}/people` or `POST /staff`: creates the person and sends the invitation. */
export async function createPerson(clientId: string | null, input: PersonInput): Promise<Person> {
  await wait()
  assertEmailDomain(clientId, input.email)
  if (db.users.some((item) => item.email.toLowerCase() === input.email.toLowerCase())) {
    throw new ApiError('duplicate_email', 'Já existe uma pessoa com este e-mail.')
  }
  const person: Person = {
    id: newId('u'),
    side: clientId ? SIDE.client : SIDE.limeira,
    clientId,
    name: input.name,
    email: input.email,
    phone: input.phone,
    role: input.role,
    active: true,
    canAddPeople: Boolean(input.canAddPeople),
    professionalRegistration: input.professionalRegistration ?? '',
    hasPassword: false,
    invitationPending: true,
  }
  db.users.push(person)
  return clone(person)
}

/** `PATCH /people/{id}`. */
export async function updatePerson(
  personId: string,
  input: Partial<PersonInput> & { active?: boolean },
): Promise<Person> {
  await wait()
  const person = db.users.find((item) => item.id === personId)
  if (!person) throw new ApiError('not_found', 'Pessoa não encontrada.')
  if (person.id === requireMockUser().id && input.active === false) {
    throw new ApiError('cannot_deactivate_self', 'Você não pode desativar o seu próprio acesso.')
  }
  Object.assign(person, input)
  return clone(person)
}

/** `PUT` / `DELETE /projects/{id}/assignments/{userId}`: what the person may do in one project. */
export async function setProjectRole(
  personId: string,
  projectId: string,
  role: ProjectRole | null,
): Promise<void> {
  await wait(120)
  const project = db.projects.find((item) => item.id === projectId)
  const person = db.users.find((item) => item.id === personId)
  if (!project || !person) throw new ApiError('not_found', 'Registro não encontrado.')
  project.assignments = project.assignments.filter((item) => item.userId !== personId)
  if (role === 'coord') {
    for (const assignment of project.assignments) {
      if (assignment.role === 'coord') assignment.role = 'ver'
    }
    project.coordClient = { id: person.id, name: person.name }
  }
  if (role) project.assignments.push({ userId: personId, role })
  if (!role && project.coordClient?.id === personId) project.coordClient = null
}

/** `POST /users/{id}/invitation`. */
export async function resendInvitation(personId: string): Promise<void> {
  await wait()
  const person = db.users.find((item) => item.id === personId)
  if (!person) throw new ApiError('not_found', 'Pessoa não encontrada.')
  person.invitationPending = true
}
