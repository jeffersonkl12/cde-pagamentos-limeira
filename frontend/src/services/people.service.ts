import { http } from '@boot/http.boot'
import type { ProjectRole } from '@constants/access.constants'
import type { ApiProject } from '@typings/project-board.types'
import type { ApiUser, NewClientPersonBody, PersonChanges } from '@typings/register.types'
import { fetchAllPages } from './pagination.service'

const id = encodeURIComponent

export function fetchClientPeople(clientId: string): Promise<ApiUser[]> {
  return fetchAllPages<ApiUser>(`/clients/${id(clientId)}/people`)
}

/** The projects where access can still change: the api refuses cancelled and archived ones. */
export async function fetchRunningProjects(): Promise<ApiProject[]> {
  const projects = await fetchAllPages<ApiProject>('/projects')
  return projects.filter((project) => !project.cancelled && !project.archived)
}

/** The api creates the account and sends the invitation to choose a password. */
export async function createClientPerson(
  clientId: string,
  body: NewClientPersonBody,
): Promise<ApiUser> {
  const { data } = await http.post<ApiUser>(`/clients/${id(clientId)}/people`, body)
  return data
}

/** The version travels in `If-Match`, so an edit never overwrites someone else's (spec 8.2). */
export async function updatePerson(person: ApiUser, changes: PersonChanges): Promise<ApiUser> {
  const { data } = await http.patch<ApiUser>(`/people/${id(person.id)}`, changes, {
    headers: { 'If-Match': String(person.version) },
  })
  return data
}

export async function resendInvitation(userId: string): Promise<void> {
  await http.post(`/users/${id(userId)}/invitation`)
}

/** Naming a coordinator turns the previous one into a viewer, in the api. */
export async function setProjectRole(
  projectId: string,
  userId: string,
  role: ProjectRole | null,
): Promise<void> {
  const path = `/projects/${id(projectId)}/assignments/${id(userId)}`
  if (role) await http.put(path, { role })
  else await http.delete(path)
}
