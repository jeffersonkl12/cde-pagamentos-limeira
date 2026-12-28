import { http } from '@boot/http.boot'
import type { ApiPendings } from '@typings/project-board.types'
import type {
  ApiDocument,
  ApiLogEntry,
  ApiNote,
  ApiNoteView,
  ApiPhaseDetail,
  ApiProjectDetail,
  ApiReplanning,
  ApiScheduleDetail,
  ProjectBundle,
} from '@typings/project-view.types'
import { fetchAllPages } from './pagination.service'

async function get<T>(path: string): Promise<T> {
  const { data } = await http.get<T>(path)
  return data
}

/** Everything the screen of a project shows. */
export async function fetchProjectBundle(projectId: string): Promise<ProjectBundle> {
  const base = `/projects/${encodeURIComponent(projectId)}`
  const [project, schedule, pendings, phases, documents, notes, replannings, log, siblings] =
    await Promise.all([
      get<ApiProjectDetail>(base),
      get<ApiScheduleDetail>(`${base}/schedule`),
      get<ApiPendings>(`${base}/pendings`),
      get<ApiPhaseDetail[]>(`${base}/phases`),
      get<ApiDocument[]>(`${base}/documents`),
      get<ApiNote[]>(`${base}/notes`),
      get<ApiReplanning[]>(`${base}/replannings`),
      fetchAllPages<ApiLogEntry>(`${base}/log`),
      fetchAllPages<{ id: string; worksite: string }>('/projects'),
    ])
  return {
    project,
    schedule,
    pendings,
    phases,
    documents,
    notes,
    replannings,
    log,
    siblings: siblings.map(({ id, worksite }) => ({ id, worksite })),
  }
}

/** Where the browser gets a file. `view` opens it without counting as a download. */
export function fileUrl(fileId: string, view = false): string {
  return `${http.defaults.baseURL}/files/${fileId}${view ? '?ver=1' : ''}`
}

export function setZipUrl(projectId: string, discipline: string, revision: string): string {
  const query = new URLSearchParams({ disc: discipline, rev: revision })
  return `${http.defaults.baseURL}/projects/${projectId}/set?${query}`
}

export function projectFolderUrl(projectId: string): string {
  return `${http.defaults.baseURL}/projects/${projectId}/folder`
}

export async function approvePhase(projectId: string, phase: string, notes: string): Promise<void> {
  await http.post(`/projects/${projectId}/phases/${phase}/approve`, { notes: notes || undefined })
}

export async function requestAdjustments(
  projectId: string,
  phase: string,
  notes: string,
): Promise<void> {
  await http.post(`/projects/${projectId}/phases/${phase}/request-adjustments`, { notes })
}

export async function replyToNote(noteId: string, text: string): Promise<void> {
  await http.post(`/notes/${noteId}/replies`, { text })
}

export async function addressNote(noteId: string): Promise<void> {
  await http.post(`/notes/${noteId}/address`)
}

export async function closeNote(noteId: string): Promise<void> {
  await http.post(`/notes/${noteId}/close`)
}

/** Limeira accepts a client file, or returns it with the reason. */
export async function conferDocument(
  projectId: string,
  code: string,
  reason: string | null,
): Promise<void> {
  await http.post(`/projects/${projectId}/documents/${encodeURIComponent(code)}/confer`, {
    approved: reason === null,
    reason: reason ?? undefined,
  })
}

export async function acknowledgeReplanning(replanningId: string): Promise<void> {
  await http.post(`/replannings/${replanningId}/acknowledge`)
}

export async function createNote(
  projectId: string,
  note: {
    kind: string
    title: string
    body: string
    phase: string
    sheetCode?: string
    view?: ApiNoteView
  },
): Promise<void> {
  await http.post(`/projects/${projectId}/notes`, note)
}

export async function cancelProject(projectId: string, reason: string): Promise<void> {
  await http.post(`/projects/${projectId}/cancel`, { reason })
}
