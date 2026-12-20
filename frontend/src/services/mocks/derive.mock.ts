import {
  DISCIPLINE_LABEL,
  PHASE_INFO,
  PHASE_ORDER,
  PHASE_STATUS,
  type Phase,
  type PhaseStatus,
  PLAN_DISCIPLINES,
} from '@constants/phase.constants'
import { canDecide, canWriteNotes, isLimeiraCoordinator } from '@services/permission.service'
import type { Note } from '@typings/note.types'
import type { Actor } from '@typings/people.types'
import type { ChecklistItem, PhaseDetail, Revision, SheetSet } from '@typings/phase.types'
import type {
  CurvePoint,
  PhaseSummary,
  Project,
  Schedule,
  ScheduleStage,
} from '@typings/project.types'
import { addDays, diffDays, todayIso } from '@utils/date.utils'
import { pluralize } from '@utils/format.utils'
import { db } from './db.mock'
import type { PhaseState } from './projects.mock'
import type { NoteRecord } from './workspace.mock'

export function stateOf(projectId: string, phase: Phase): PhaseState {
  const states = db.phaseStates[projectId] ?? {}
  db.phaseStates[projectId] = states
  const existing = states[phase]
  if (existing) return existing
  const created: PhaseState = {
    approvedAt: null,
    approvedBy: null,
    approvalDueOn: null,
    adjustments: null,
    revisions: [],
    sets: [],
    finalFiles: [],
  }
  states[phase] = created
  return created
}

function missingDisciplines(project: Project): string[] {
  const sets = stateOf(project.id, 'executive').sets
  return PLAN_DISCIPLINES[project.plan]
    .filter((discipline) => !sets.some((set) => set.discipline === discipline))
    .map((discipline) => DISCIPLINE_LABEL[discipline])
}

function secondInstallmentPaid(project: Project): boolean {
  const contract = db.contracts[project.proposalId]
  return contract?.installments.find((item) => item.n === 2)?.status === 'paid'
}

export function lockedReason(project: Project, phase: Phase): string | null {
  const index = PHASE_ORDER.indexOf(phase)
  const previous = PHASE_ORDER[index - 1]
  if (previous && !stateOf(project.id, previous).approvedAt) {
    return `Disponível depois da etapa “${PHASE_INFO[previous].title}”.`
  }
  if (phase === 'executive' && !secondInstallmentPaid(project)) {
    return 'Disponível depois do pagamento da parcela 2.'
  }
  return null
}

export function currentRevision(state: PhaseState): Revision | null {
  return [...state.revisions].reverse().find((item) => !item.archived && item.forApproval) ?? null
}

export function phaseStatus(project: Project, phase: Phase): PhaseStatus {
  const state = stateOf(project.id, phase)
  if (state.approvedAt) return PHASE_STATUS.approved
  if (lockedReason(project, phase)) return PHASE_STATUS.unavailable
  if (state.adjustments) return PHASE_STATUS.adjustmentsRequested
  if (phase === 'conceptual' || phase === 'basic') {
    return currentRevision(state) ? PHASE_STATUS.inApproval : PHASE_STATUS.available
  }
  if (phase === 'executive') {
    const complete = state.sets.length > 0 && missingDisciplines(project).length === 0
    return complete ? PHASE_STATUS.inApproval : PHASE_STATUS.available
  }
  return PHASE_STATUS.available
}

export function phaseSummaries(project: Project): PhaseSummary[] {
  return PHASE_ORDER.map((phase) => ({
    phase,
    status: phaseStatus(project, phase),
    approvedAt: stateOf(project.id, phase).approvedAt,
  }))
}

// ---------- Phase detail and the "before approving" checklist ----------

function notesOf(projectId: string, phase: Phase): NoteRecord[] {
  return db.notes.filter((note) => note.projectId === projectId && note.phase === phase)
}

function viewedItem(
  id: string,
  noun: string,
  items: { viewed: boolean }[],
  target: ChecklistItem['target'],
): ChecklistItem {
  const seen = items.filter((item) => item.viewed).length
  return {
    id,
    label: `Ver ${noun}`,
    detail: seen === items.length ? 'Tudo visto' : `${seen} de ${items.length} vistas`,
    done: seen === items.length,
    target,
  }
}

function buildChecklist(project: Project, phase: Phase, state: PhaseState): ChecklistItem[] {
  const checklist: ChecklistItem[] = []
  const revision = currentRevision(state)
  if (revision && (phase === 'conceptual' || phase === 'basic')) {
    const facades = revision.items.filter((item) => item.kind === 'facade')
    const layouts = revision.items.filter((item) => item.kind === 'layout')
    if (facades.length) checklist.push(viewedItem('facades', 'as fachadas', facades, 'facades'))
    if (layouts.length)
      checklist.push(viewedItem('layouts', 'o layout dos pavimentos', layouts, 'layouts'))
  }
  if (phase === 'executive') {
    for (const set of state.sets) {
      checklist.push({
        id: `set-${set.discipline}`,
        label: `Abrir as pranchas de ${DISCIPLINE_LABEL[set.discipline]}`,
        detail: set.viewed ? 'Pranchas abertas' : `${set.sheets.length} pranchas`,
        done: set.viewed,
        target: 'sheets',
      })
    }
    const missing = missingDisciplines(project)
    if (missing.length) {
      checklist.push({
        id: 'missing-sets',
        label: 'Aguardar as pranchas que faltam',
        detail: `A Limeira ainda vai enviar: ${missing.join(', ')}.`,
        done: false,
        target: 'deliverables',
      })
    }
  }
  const openNotes = notesOf(project.id, phase).filter((note) => note.status !== 'closed')
  checklist.push({
    id: 'notes',
    label: 'Resolver as notas da etapa',
    detail: openNotes.length
      ? pluralize(openNotes.length, 'nota em aberto', 'notas em aberto')
      : 'Nenhuma nota em aberto',
    done: openNotes.length === 0,
    target: 'notes',
  })
  return checklist
}

export function buildPhaseDetail(project: Project, phase: Phase, actor: Actor): PhaseDetail {
  const state = stateOf(project.id, phase)
  const status = phaseStatus(project, phase)
  const checklist = buildChecklist(project, phase, state)
  const decide = canDecide(actor, project)
  const ready = checklist.every((item) => item.done)
  const approvable = status === PHASE_STATUS.inApproval
  let cannotApproveReason: string | null = null
  if (approvable && !decide) {
    cannotApproveReason = `Só o coordenador do projeto${project.coordClient ? `, ${project.coordClient.name},` : ''} pode aprovar.`
  } else if (approvable && !ready) {
    cannotApproveReason = 'Conclua os passos acima para liberar a aprovação.'
  }
  return {
    phase,
    status,
    approvedAt: state.approvedAt,
    approvedBy: state.approvedBy,
    approvalDueOn: state.approvalDueOn,
    adjustments: state.adjustments,
    blockingNoteIds: notesOf(project.id, phase)
      .filter((note) => note.status !== 'closed')
      .map((note) => note.id),
    revisions: state.revisions,
    sets: state.sets,
    lockedReason: lockedReason(project, phase),
    checklist,
    canApprove: approvable && decide && ready,
    cannotApproveReason,
    finalFiles: state.finalFiles,
  }
}

// ---------- Schedule and S curve ----------

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function buildSchedule(project: Project): Schedule {
  const today = todayIso()
  const weights = project.stages.map((stage) => Math.max(1, diffDays(stage.startOn, stage.endOn)))
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)

  let shift = 0
  let currentFound = false
  const stages: ScheduleStage[] = project.stages.map((stage) => {
    const done = stage.realEndOn !== null
    let status: ScheduleStage['status'] = 'upcoming'
    let forecastEndOn = addDays(stage.endOn, shift)
    if (done) {
      status = 'done'
      forecastEndOn = stage.realEndOn ?? stage.endOn
      shift = diffDays(stage.endOn, forecastEndOn)
    } else if (!currentFound) {
      currentFound = true
      status = 'current'
      if (today > stage.endOn) {
        forecastEndOn = today
        shift = diffDays(stage.endOn, today)
      } else {
        forecastEndOn = addDays(stage.endOn, Math.max(0, shift))
      }
    }
    return {
      ...stage,
      status,
      forecastEndOn,
      delayDays: Math.max(0, diffDays(stage.endOn, forecastEndOn)),
    }
  })

  const plannedAt = (on: string): number =>
    project.stages.reduce(
      (sum, stage, index) =>
        sum +
        (weights[index] ?? 0) *
          clamp01(diffDays(stage.startOn, on) / Math.max(1, diffDays(stage.startOn, stage.endOn))),
      0,
    ) / totalWeight

  const actualNow =
    project.stages.reduce((sum, stage, index) => {
      const weight = weights[index] ?? 0
      if (stage.realEndOn) return sum + weight
      if (stage.realStartOn) {
        return (
          sum +
          weight *
            Math.min(
              0.9,
              clamp01(
                diffDays(stage.realStartOn, today) /
                  Math.max(1, diffDays(stage.startOn, stage.endOn)),
              ),
            )
        )
      }
      return sum
    }, 0) / totalWeight

  const lastStage = stages[stages.length - 1]
  const endPlannedOn = lastStage?.endOn ?? today
  const endForecastOn = lastStage?.forecastEndOn ?? today
  const plannedPercent = Math.round(plannedAt(today) * 100)
  const progressPercent = Math.round(actualNow * 100)

  const curve: CurvePoint[] = []
  const lastOn = endForecastOn > endPlannedOn ? endForecastOn : endPlannedOn
  const ratio = plannedPercent > 0 ? progressPercent / plannedPercent : 1
  for (let on = project.startOn; on <= addDays(lastOn, 7); on = addDays(on, 7)) {
    const planned = Math.round(plannedAt(on) * 100)
    const past = on <= today
    curve.push({
      on,
      planned,
      actual: past ? Math.min(100, Math.round(planned * ratio)) : null,
      projection:
        !past || addDays(on, 7) > today
          ? Math.min(
              100,
              Math.round(
                progressPercent +
                  ((100 - progressPercent) * Math.max(0, diffDays(today, on))) /
                    Math.max(1, diffDays(today, endForecastOn)),
              ),
            )
          : null,
    })
  }
  return {
    stages,
    progressPercent,
    plannedPercent,
    endPlannedOn,
    endForecastOn,
    delayDays: Math.max(0, diffDays(endPlannedOn, endForecastOn)),
    curve,
  }
}

// ---------- Notes as seen by one person ----------

export function toNote(record: NoteRecord, project: Project, actor: Actor): Note {
  const { projectId: _projectId, ...rest } = record
  const writer = canWriteNotes(actor, project)
  const clientTurn = actor.side === 'client' && writer && record.turn === 'client'
  const limeiraTurn =
    actor.side === 'limeira' && isLimeiraCoordinator(actor, project) && record.turn === 'limeira'
  return {
    ...rest,
    actions: {
      reply: clientTurn || limeiraTurn,
      address: limeiraTurn && record.kind !== 'question',
      close: clientTurn,
      confer: clientTurn && record.status === 'addressed',
    },
  }
}

export function allSets(project: Project): SheetSet[] {
  return stateOf(project.id, 'executive').sets
}
