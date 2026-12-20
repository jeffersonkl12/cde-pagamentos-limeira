import type { Phase } from '@constants/phase.constants'
import { PHASE_INFO, PLAN_DISCIPLINES } from '@constants/phase.constants'
import { ApiError } from '@services/error.service'
import { clone, day, wait } from '@services/mocks/clock.mock'
import { appendLog, db, requireProject } from '@services/mocks/db.mock'
import { buildPhaseDetail, currentRevision, stateOf } from '@services/mocks/derive.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { canDecide, isLimeiraCoordinator } from '@services/permission.service'
import type { PhaseDetail, Revision } from '@typings/phase.types'
import { addBusinessDays, todayIso } from '@utils/date.utils'

/** `GET /projects/{id}/phases/{phase}` (the API returns every phase from `GET /projects/{id}/phases`). */
export async function fetchPhase(projectId: string, phase: Phase): Promise<PhaseDetail> {
  await wait(140)
  const actor = requireMockUser()
  return clone(buildPhaseDetail(requireProject(projectId, actor), phase, actor))
}

/** Marks a facade, layout or sheet set as seen (the "before approving" checklist). */
export async function markItemViewed(projectId: string, phase: Phase, code: string): Promise<void> {
  const state = stateOf(projectId, phase)
  const revision = currentRevision(state)
  const item = revision?.items.find((entry) => entry.code === code)
  if (item) item.viewed = true
  const set = state.sets.find((entry) => `${entry.discipline}` === code)
  if (set) set.viewed = true
}

/** `POST /projects/{id}/phases/{phase}/approve`: irreversible. */
export async function approvePhase(projectId: string, phase: Phase, notes: string): Promise<void> {
  await wait(300)
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  const detail = buildPhaseDetail(project, phase, actor)
  if (!detail.canApprove) {
    throw new ApiError(
      'phase_not_ready',
      detail.cannotApproveReason ?? 'Esta etapa ainda não pode ser aprovada.',
    )
  }
  const state = stateOf(projectId, phase)
  state.approvedAt = todayIso()
  state.approvedBy = actor.name
  state.approvalDueOn = null
  appendLog(
    projectId,
    'decision',
    `${PHASE_INFO[phase].title} aprovado por ${actor.name}.${notes ? ` Observação: ${notes}` : ''}`,
    actor.name,
  )
}

/** `POST /projects/{id}/phases/{phase}/request-adjustments`. */
export async function requestPhaseAdjustments(
  projectId: string,
  phase: Phase,
  notes: string,
): Promise<void> {
  await wait(300)
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!canDecide(actor, project))
    throw new ApiError('forbidden', 'Só o coordenador do projeto pode pedir ajustes.')
  if (!notes.trim())
    throw new ApiError('notes_required', 'Descreva o ajuste pedido para a Limeira poder agir.')
  const state = stateOf(projectId, phase)
  state.adjustments = { notes: notes.trim(), requestedAt: todayIso(), requestedBy: actor.name }
  appendLog(
    projectId,
    'decision',
    `${actor.name} pediu ajustes no ${PHASE_INFO[phase].title.toLowerCase()}.`,
    actor.name,
  )
}

function nextRevisionCode(projectId: string): string {
  const codes = Object.values(db.phaseStates[projectId] ?? {}).flatMap(
    (state) => state?.revisions.map((item) => item.code) ?? [],
  )
  const highest = codes.reduce((max, code) => Math.max(max, Number(code.slice(1)) || 0), 0)
  return `P${String(highest + 1).padStart(2, '0')}`
}

/** `POST /projects/{id}/models/{phase}/revisions` (Limeira shares a new revision for approval). */
export async function uploadRevision(
  projectId: string,
  phase: Phase,
  fileNames: string[],
): Promise<Revision> {
  await wait(500)
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!isLimeiraCoordinator(actor, project))
    throw new ApiError('forbidden', 'Só a coordenação da Limeira envia revisões.')
  const state = stateOf(projectId, phase)
  const previous = state.revisions.at(-1)
  for (const item of state.revisions) item.archived = true
  const revision: Revision = {
    code: nextRevisionCode(projectId),
    state: 'shared',
    sharedOn: todayIso(),
    forApproval: true,
    originCode: null,
    archived: false,
    items: (previous?.items ?? []).map((item) => ({ ...item, viewed: false })),
    files:
      fileNames.length > 0
        ? fileNames.map((name, index) => ({
            discipline: PLAN_DISCIPLINES[project.plan][index] ?? 'ARQ',
            name,
            sizeMb: 24,
          }))
        : (previous?.files ?? []),
  }
  state.revisions.push(revision)
  state.adjustments = null
  state.approvalDueOn = addBusinessDays(todayIso(), 5)
  appendLog(
    projectId,
    'publication',
    `Revisão ${revision.code} compartilhada para aprovação.`,
    actor.name,
  )
  return clone(revision)
}

/** `POST /projects/{id}/models/{phase}/publish-c` and `.../executive/sets/{discipline}/publish-a2`. */
export async function publishApproved(projectId: string, phase: Phase): Promise<void> {
  await wait(400)
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!isLimeiraCoordinator(actor, project))
    throw new ApiError('forbidden', 'Só a coordenação da Limeira publica versões.')
  const state = stateOf(projectId, phase)
  if (phase === 'executive') {
    for (const set of state.sets) set.state = 'A2'
  } else {
    const approved = state.revisions.at(-1)
    if (approved && approved.state === 'shared') {
      const count = db.phaseStates[projectId]
        ? Object.values(db.phaseStates[projectId])
            .flatMap((item) => item?.revisions ?? [])
            .filter((item) => item.state === 'published').length
        : 0
      state.revisions.push({
        ...clone(approved),
        code: `C${String(count + 1).padStart(2, '0')}`,
        state: 'published',
        forApproval: false,
        originCode: approved.code,
        sharedOn: day(0),
        archived: false,
      })
      approved.archived = true
    }
  }
  appendLog(
    projectId,
    'publication',
    `${PHASE_INFO[phase].title}: versão final publicada para a obra.`,
    actor.name,
  )
}

/** `POST /projects/{id}/phases/preliminary/publish`. */
export async function publishPreliminary(projectId: string): Promise<void> {
  await wait(400)
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!isLimeiraCoordinator(actor, project))
    throw new ApiError('forbidden', 'Só a coordenação da Limeira publica o estudo.')
  const pending = (db.documents[projectId] ?? []).filter(
    (item) => item.side === 'client' && item.review !== 'approved',
  )
  if (pending.length)
    throw new ApiError(
      'documents_pending',
      'Ainda há documentos do cliente sem conferência aprovada.',
    )
  const state = stateOf(projectId, 'preliminary')
  state.approvedAt = todayIso()
  state.revisions.push({
    code: 'C01',
    state: 'published',
    sharedOn: todayIso(),
    forApproval: false,
    originCode: null,
    archived: false,
    items: [],
    files: [],
  })
  appendLog(projectId, 'publication', 'Estudo preliminar concluído e publicado.', actor.name)
}
