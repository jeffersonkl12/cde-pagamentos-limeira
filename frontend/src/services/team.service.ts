import { http } from '@boot/http.boot'
import type { Discipline } from '@constants/phase.constants'
import type { ApiProject } from '@typings/project-board.types'
import type {
  ApiDesigner,
  ApiUser,
  DesignerChanges,
  NewDesignerBody,
  NewStaffBody,
  StaffChanges,
} from '@typings/register.types'
import { fetchAllPages } from './pagination.service'

const id = encodeURIComponent

/** The version travels in `If-Match`, so an edit never overwrites someone else's (spec 8.2). */
const ifMatch = (version: number) => ({ headers: { 'If-Match': String(version) } })

export function fetchStaff(): Promise<ApiUser[]> {
  return fetchAllPages<ApiUser>('/staff')
}

export function fetchDesigners(): Promise<ApiDesigner[]> {
  return fetchAllPages<ApiDesigner>('/designers')
}

/** Cancelled and archived ones too: they still say who coordinated and who signed. */
export function fetchTeamProjects(): Promise<ApiProject[]> {
  return fetchAllPages<ApiProject>('/projects')
}

export async function createStaff(body: NewStaffBody): Promise<ApiUser> {
  const { data } = await http.post<ApiUser>('/staff', body)
  return data
}

export async function updateStaff(person: ApiUser, changes: StaffChanges): Promise<ApiUser> {
  const { data } = await http.patch<ApiUser>(
    `/staff/${id(person.id)}`,
    changes,
    ifMatch(person.version),
  )
  return data
}

export async function createDesigner(body: NewDesignerBody): Promise<ApiDesigner> {
  const { data } = await http.post<ApiDesigner>('/designers', body)
  return data
}

export async function updateDesigner(
  designer: ApiDesigner,
  changes: DesignerChanges,
): Promise<ApiDesigner> {
  const { data } = await http.patch<ApiDesigner>(
    `/designers/${id(designer.id)}`,
    changes,
    ifMatch(designer.version),
  )
  return data
}

export async function setLimeiraCoordinator(projectId: string, userId: string): Promise<void> {
  await http.put(`/projects/${id(projectId)}/coordination/limeira`, { userId })
}

export async function setDisciplineAuthor(
  projectId: string,
  discipline: Discipline,
  authorId: string,
): Promise<void> {
  await http.put(`/projects/${id(projectId)}/responsibles/${discipline}`, { authorId })
}
