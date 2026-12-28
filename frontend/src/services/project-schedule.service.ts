/** Progress, planned × actual and replanning. Dates and delays come from the api. */
import { PHASE, PHASE_INFO, type Phase } from '@constants/phase.constants'
import type {
  GanttBar,
  GanttView,
  ProjectBundle,
  ProjectViewer,
  ReplanningView,
  ScheduleView,
} from '@typings/project-view.types'
import { addDays, diffDays, formatDate, parseIsoDate, todayIso } from '@utils/date.utils'
import { countLabel } from '@utils/format.utils'

/** A stage with its planned, actual and forecast dates together. */
interface StageDates {
  phase: Phase
  state: 'done' | 'current' | 'future'
  plannedStart: string
  plannedEnd: string
  realStart: string
  realEnd: string | null
  forecastStart: string
  forecastEnd: string
  delayDays: number
}

const MONTH_LABEL_MARGIN = 0.08
const MIN_BAR_DAYS = 0.6
const AXIS_PADDING_DAYS = 3

export function stageDates(bundle: ProjectBundle): StageDates[] {
  return bundle.schedule.rows.map((row) => {
    const real = bundle.project.stages.find((stage) => stage.phase === row.phase)
    return {
      phase: row.phase,
      state: row.state,
      plannedStart: row.plannedStartOn,
      plannedEnd: row.plannedEndOn,
      realStart: real?.realStartOn ?? row.forecastStartOn,
      realEnd: real?.realEndOn ?? null,
      forecastStart: row.forecastStartOn,
      forecastEnd: row.forecastEndOn,
      delayDays: row.delayDays,
    }
  })
}

export function finalDelay(bundle: ProjectBundle): number {
  return Math.max(0, bundle.schedule.rows.at(-1)?.delayDays ?? 0)
}

function fraction(day: string, start: string, end: string): number {
  if (day <= start) return 0
  if (day >= end) return 1
  return diffDays(start, day) / Math.max(1, diffDays(start, end))
}

/** Accumulated progress today, each stage weighted by its planned duration. */
export function progressPercent(bundle: ProjectBundle): number {
  const today = todayIso()
  let total = 0
  let done = 0
  for (const stage of stageDates(bundle)) {
    const weight = Math.max(1, diffDays(stage.plannedStart, stage.plannedEnd))
    total += weight
    if (stage.state === 'done') done += weight
    else if (stage.state === 'current') {
      done += weight * fraction(today, stage.realStart, stage.forecastEnd)
    }
  }
  return total === 0 ? 0 : Math.round((done / total) * 100)
}

function daysText(days: number): string {
  return countLabel(days, 'dia', 'dias')
}

function rowText(stage: StageDates): string {
  const late = stage.delayDays > 0
  if (stage.state === 'done') {
    return late
      ? `Concluída com ${daysText(stage.delayDays)} de atraso`
      : `Concluída no prazo · ${formatDate(stage.realEnd ?? stage.forecastEnd)}`
  }
  if (stage.state === 'current') {
    return late
      ? `Em andamento · previsão ${formatDate(stage.forecastEnd)} (${daysText(stage.delayDays)} de atraso)`
      : `Em andamento · em dia · entrega ${formatDate(stage.plannedEnd)}`
  }
  return late
    ? `Nova previsão ${formatDate(stage.forecastEnd)} (+${daysText(stage.delayDays)})`
    : `Planejada · ${formatDate(stage.plannedStart)} a ${formatDate(stage.plannedEnd)}`
}

/** ISO dates compare as text. */
function earlierOf(a: string, b: string): string {
  return a < b ? a : b
}

function laterOf(a: string, b: string): string {
  return a > b ? a : b
}

type Bar = (kind: GanttBar['kind'], from: string, to: string, title: string) => GanttBar

function doneBars(stage: StageDates, bar: Bar): GanttBar[] {
  const end = stage.realEnd ?? stage.forecastEnd
  const onTimeEnd = earlierOf(end, stage.plannedEnd)
  const title = `Realizado: ${formatDate(stage.realStart)} a ${formatDate(end)}`
  const bars = [bar('done', stage.realStart, onTimeEnd, title)]
  if (stage.delayDays > 0) {
    bars.push(bar('late', stage.plannedEnd, end, `Atraso: ${daysText(stage.delayDays)}`))
  }
  return bars
}

function currentBars(stage: StageDates, bar: Bar): GanttBar[] {
  const today = todayIso()
  const late = stage.delayDays > 0
  const bars = [
    bar('progress', stage.realStart, today, `Em andamento desde ${formatDate(stage.realStart)}`),
  ]
  const onTimeEnd = late ? stage.plannedEnd : stage.forecastEnd
  if (today < onTimeEnd) {
    bars.push(bar('forecast', today, onTimeEnd, `Previsão: ${formatDate(stage.forecastEnd)}`))
  }
  if (late) {
    const from = laterOf(stage.plannedEnd, today)
    bars.push(bar('late', from, stage.forecastEnd, `Atraso previsto: ${daysText(stage.delayDays)}`))
  }
  return bars
}

function stageBars(stage: StageDates, bar: Bar): GanttBar[] {
  const planned = bar(
    'planned',
    stage.plannedStart,
    stage.plannedEnd,
    `Planejado: ${formatDate(stage.plannedStart)} a ${formatDate(stage.plannedEnd)}`,
  )
  if (stage.state === 'done') return [planned, ...doneBars(stage, bar)]
  if (stage.state === 'current') return [planned, ...currentBars(stage, bar)]
  if (stage.delayDays <= 0) return [planned]
  const title = `Nova previsão: ${formatDate(stage.forecastStart)} a ${formatDate(stage.forecastEnd)}`
  return [planned, bar('forecast', stage.forecastStart, stage.forecastEnd, title)]
}

function monthLabel(iso: string): string {
  const date = parseIsoDate(iso)
  const name = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
  return date.getMonth() === 0 ? `${name}/${String(date.getFullYear()).slice(2)}` : name
}

function firstDaysOfMonths(from: string, to: string): string[] {
  const months: string[] = []
  const date = parseIsoDate(from)
  date.setDate(1)
  date.setMonth(date.getMonth() + 1)
  while (date.getTime() < parseIsoDate(to).getTime()) {
    const month = String(date.getMonth() + 1).padStart(2, '0')
    months.push(`${date.getFullYear()}-${month}-01`)
    date.setMonth(date.getMonth() + 1)
  }
  return months
}

function buildGantt(stages: StageDates[]): GanttView {
  const today = todayIso()
  const dates = stages
    .flatMap((stage) => [
      stage.plannedStart,
      stage.plannedEnd,
      stage.realStart,
      stage.realEnd ?? stage.forecastEnd,
      stage.forecastEnd,
    ])
    .concat(today)
    .sort()
  const start = addDays(dates[0] ?? today, -AXIS_PADDING_DAYS)
  const end = addDays(dates.at(-1) ?? today, AXIS_PADDING_DAYS)
  const span = diffDays(start, end)
  const position = (iso: string) => (diffDays(start, iso) / span) * 100
  const bar: Bar = (kind, from, to, title) => ({
    kind,
    title,
    left: position(from),
    width: (Math.max(diffDays(from, to), MIN_BAR_DAYS) / span) * 100,
  })

  return {
    today: position(today),
    // A month too close to "hoje" would be written over it.
    months: firstDaysOfMonths(start, end)
      .filter((month) => Math.abs(diffDays(month, today)) > span * MONTH_LABEL_MARGIN)
      .map((month) => ({ left: position(month), label: monthLabel(month) })),
    rows: stages.map((stage) => ({
      name: PHASE_INFO[stage.phase].title,
      text: rowText(stage),
      isLate: stage.delayDays > 0,
      bars: stageBars(stage, bar),
    })),
  }
}

export function buildSchedule(bundle: ProjectBundle): ScheduleView {
  const stages = stageDates(bundle)
  const last = stages.at(-1)
  const plannedEnd = last ? formatDate(last.plannedEnd) : '—'
  const forecastEnd = last ? formatDate(last.forecastEnd) : '—'
  const isLate = finalDelay(bundle) > 0
  // The final delivery closes the project; it is not counted as a stage.
  const counted = stages.filter((stage) => stage.phase !== PHASE.delivery)
  return {
    percent: progressPercent(bundle),
    isLate,
    message: isLate
      ? `Entrega final reprogramada para ${forecastEnd} (planejada ${plannedEnd})`
      : `Em dia · entrega final em ${plannedEnd}`,
    facts: [
      {
        label: 'Início do projeto',
        value: stages[0] ? formatDate(stages[0].plannedStart) : '—',
      },
      {
        label: 'Etapas concluídas',
        value: `${counted.filter((stage) => stage.state === 'done').length} de ${counted.length}`,
      },
      { label: 'Entrega final planejada', value: plannedEnd },
      { label: 'Entrega final prevista', value: forecastEnd },
    ],
    gantt: buildGantt(stages),
  }
}

/** The pending or last approved replanning, as much of it as the viewer may see. */
export function buildReplanning(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
): ReplanningView | null {
  const latest = [...bundle.replannings]
    .sort((a, b) => b.proposedAt.localeCompare(a.proposedAt))
    .find((item) => item.status === 'approved' || (viewer.isTeam && item.status === 'pending'))
  if (!latest) return null

  const rows = latest.stages.map((stage) => ({
    name: PHASE_INFO[stage.phase].title,
    before: `${formatDate(stage.startOn)} – ${formatDate(stage.endOn)}`,
    after: `${formatDate(stage.newStartOn)} – ${formatDate(stage.newEndOn)}`,
  }))
  const summary = `Entrega final: de ${formatDate(latest.endBefore)} para ${formatDate(latest.endAfter)}. Motivo: ${latest.reason}`

  if (latest.status === 'pending') {
    return {
      id: latest.id,
      title: 'Replanejamento aguardando aprovação',
      meta: `pedido em ${formatDate(latest.proposedAt)}`,
      summary,
      rows,
      canAcknowledge: false,
    }
  }

  const isWaiting = latest.asksAcknowledgement && !latest.acknowledgement
  const waitingTitle = viewer.isTeam ? 'Aguardando a ciência do cliente' : 'A entrega final mudou'
  const decidedOn = latest.decidedAt ? formatDate(latest.decidedAt) : ''
  return {
    id: latest.id,
    title: isWaiting ? waitingTitle : `Cronograma replanejado em ${decidedOn}`,
    meta: latest.acknowledgement
      ? `ciência: ${latest.acknowledgement.by}, ${formatDate(latest.acknowledgement.at)}`
      : `replanejado em ${decidedOn}`,
    summary,
    rows,
    canAcknowledge:
      isWaiting &&
      bundle.pendings.client.some((item) => item.kind === 'replanning_acknowledgement'),
  }
}
