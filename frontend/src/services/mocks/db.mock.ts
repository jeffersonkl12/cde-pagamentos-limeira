import { ApiError } from '@services/error.service'
import { isProjectVisible } from '@services/permission.service'
import type { Actor } from '@typings/people.types'
import type { Project } from '@typings/project.types'
import { contracts, proposals, requests } from './commercial.mock'
import { clients, designers, users } from './people.mock'
import { logs, phaseStates, projects, replannings } from './projects.mock'
import { documents, notes, notices } from './workspace.mock'

/** The in-memory database of the mocked front end. Changes last until the page is reloaded. */
export const db = {
  clients,
  users,
  designers,
  requests,
  proposals,
  contracts,
  projects,
  phaseStates,
  notes,
  documents,
  logs,
  replannings,
  notices,
}

export function visibleProjects(actor: Actor): Project[] {
  return db.projects.filter((project) => isProjectVisible(actor, project))
}

export function requireProject(projectId: string, actor: Actor): Project {
  const project = db.projects.find((item) => item.id === projectId)
  if (!project || !isProjectVisible(actor, project)) {
    throw new ApiError('not_found', 'Projeto não encontrado.')
  }
  return project
}

export function appendLog(
  projectId: string,
  kind: 'permission' | 'decision' | 'publication' | 'note' | 'schedule' | 'payment' | 'start',
  text: string,
  actor: string,
): void {
  const list = db.logs[projectId] ?? []
  list.unshift({
    id: `l-${Date.now()}-${list.length}`,
    at: new Date().toISOString().slice(0, 10),
    kind,
    text,
    actor,
  })
  db.logs[projectId] = list
}
