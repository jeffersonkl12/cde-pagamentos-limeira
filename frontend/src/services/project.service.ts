import { ApiError } from '@services/error.service'
import { clone, day, wait } from '@services/mocks/clock.mock'
import { appendLog, db, requireProject, visibleProjects } from '@services/mocks/db.mock'
import { buildSchedule, phaseSummaries } from '@services/mocks/derive.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { buildTasks } from '@services/mocks/tasks.mock'
import { canDecide, isLimeiraCoordinator } from '@services/permission.service'
import type { LogEntry, Project, Replanning, Schedule } from '@typings/project.types'
import type { Pendings } from '@typings/task.types'

function present(project: Project): Project {
  return { ...clone(project), phases: phaseSummaries(project) }
}

/** `GET /projects`. */
export async function fetchProjects(): Promise<Project[]> {
  await wait()
  return visibleProjects(requireMockUser()).map(present)
}

/** `GET /projects/{id}`. */
export async function fetchProject(projectId: string): Promise<Project> {
  await wait(140)
  return present(requireProject(projectId, requireMockUser()))
}

/** `GET /projects/{id}/schedule`. */
export async function fetchSchedule(projectId: string): Promise<Schedule> {
  await wait(140)
  return buildSchedule(requireProject(projectId, requireMockUser()))
}

/** `GET /projects/{id}/log`. */
export async function fetchProjectLog(projectId: string): Promise<LogEntry[]> {
  await wait(120)
  requireProject(projectId, requireMockUser())
  return clone(db.logs[projectId] ?? [])
}

/** `GET /projects/{id}/pendings`: whose turn it is. */
export async function fetchPendings(projectId: string): Promise<Pendings> {
  await wait(120)
  const actor = requireMockUser()
  requireProject(projectId, actor)
  const mine = buildTasks(actor).filter((task) => task.projectId === projectId)
  return actor.side === 'limeira' ? { client: [], limeira: mine } : { client: mine, limeira: [] }
}

/** `GET /projects/{id}/replannings`. */
export async function fetchReplannings(projectId: string): Promise<Replanning[]> {
  await wait(120)
  requireProject(projectId, requireMockUser())
  return clone(db.replannings.filter((item) => item.projectId === projectId))
}

/** `POST /replannings/{id}/decide` (the client coordinator answers). */
export async function decideReplanning(
  replanningId: string,
  decision: 'approve' | 'refuse',
  answer: string,
): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const replanning = db.replannings.find((item) => item.id === replanningId)
  if (!replanning) throw new ApiError('not_found', 'Proposta de nova data não encontrada.')
  const project = requireProject(replanning.projectId, actor)
  if (!canDecide(actor, project))
    throw new ApiError('forbidden', 'Só o coordenador do projeto pode responder.')
  replanning.status = decision === 'approve' ? 'approved' : 'refused'
  replanning.answer = answer
  appendLog(
    project.id,
    'schedule',
    decision === 'approve'
      ? 'Nova data de entrega aprovada pelo cliente.'
      : 'Nova data de entrega recusada pelo cliente.',
    actor.name,
  )
}

/** `POST /projects/{id}/replannings` (Limeira proposes a new end date). */
export async function proposeReplanning(
  projectId: string,
  input: { reason: string; endAfter: string },
): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!isLimeiraCoordinator(actor, project))
    throw new ApiError('forbidden', 'Só a coordenação da Limeira pode replanejar.')
  const schedule = buildSchedule(project)
  db.replannings.push({
    id: `rp-${db.replannings.length + 1}`,
    projectId,
    status: 'proposed',
    reason: input.reason,
    proposedAt: day(0),
    decisionDueOn: day(5),
    endBefore: schedule.endPlannedOn,
    endAfter: input.endAfter,
    asksAcknowledgement: true,
    answer: '',
  })
  appendLog(projectId, 'schedule', 'A Limeira propôs uma nova data de entrega final.', actor.name)
}

/** `POST /projects/{id}/cancel`. */
export async function cancelProject(projectId: string, reason: string): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!isLimeiraCoordinator(actor, project))
    throw new ApiError('forbidden', 'Só a coordenação da Limeira pode cancelar.')
  project.cancelled = true
  appendLog(projectId, 'decision', `Projeto cancelado. Motivo: ${reason}`, actor.name)
}
