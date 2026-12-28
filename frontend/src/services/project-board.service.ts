import { http } from '@boot/http.boot'
import { PHASE, PHASE_INFO, PHASE_KIND, type Phase } from '@constants/phase.constants'
import type {
  ApiPendingItem,
  ApiPendings,
  ApiPhase,
  ApiProject,
  ApiSchedule,
  BoardAction,
  BoardProject,
  BoardTag,
  BoardViewer,
} from '@typings/project-board.types'
import { isPast } from '@utils/date.utils'
import { countLabel, listPt } from '@utils/format.utils'
import { fetchAllPages } from './pagination.service'

/** Sorts after any real date. */
const NO_DEADLINE = '9999-12-31'

/** What the client owes, in the order it is written on the card. */
const TURN_WORDS: { matches: (item: ApiPendingItem) => boolean; one: string; many: string }[] = [
  { matches: (item) => item.kind === 'approval', one: 'aprovação', many: 'aprovações' },
  {
    matches: (item) => item.kind === 'note' && item.phase !== PHASE.executive,
    one: 'nota',
    many: 'notas',
  },
  {
    matches: (item) => item.kind === 'note' && item.phase === PHASE.executive,
    one: 'comentário',
    many: 'comentários',
  },
  {
    matches: (item) => item.kind === 'returned_file' || item.kind === 'document_upload',
    one: 'arquivo',
    many: 'arquivos',
  },
  { matches: (item) => item.kind === 'payment', one: 'pagamento', many: 'pagamentos' },
  {
    matches: (item) => item.kind === 'replanning_acknowledgement',
    one: 'ciência de cronograma',
    many: 'ciências de cronograma',
  },
]

/** What Limeira owes (its "pending deliveries"). */
const DELIVERY_WORDS: typeof TURN_WORDS = [
  {
    matches: (item) =>
      (item.kind === 'share_revision' || item.kind === 'adjust_revision') &&
      item.phase !== PHASE.executive,
    one: 'revisão',
    many: 'revisões',
  },
  {
    matches: (item) =>
      (item.kind === 'share_revision' || item.kind === 'adjust_revision') &&
      item.phase === PHASE.executive,
    one: 'conjunto de pranchas',
    many: 'conjuntos de pranchas',
  },
  {
    matches: (item) => item.kind === 'note' && item.phase !== PHASE.executive,
    one: 'resposta a nota',
    many: 'respostas a notas',
  },
  {
    matches: (item) => item.kind === 'note' && item.phase === PHASE.executive,
    one: 'resposta a comentário',
    many: 'respostas a comentários',
  },
  {
    matches: (item) => item.kind === 'document_review',
    one: 'arquivo do cliente para aprovar',
    many: 'arquivos do cliente para aprovar',
  },
  {
    matches: (item) => item.kind === 'document_upload',
    one: 'documento a enviar',
    many: 'documentos a enviar',
  },
  { matches: (item) => item.kind === 'receipt_review', one: 'pagamento', many: 'pagamentos' },
  {
    matches: (item) => item.kind === 'replanning_decision',
    one: 'replanejamento para aprovar',
    many: 'replanejamentos para aprovar',
  },
]

function describe(items: ApiPendingItem[], words: typeof TURN_WORDS): string {
  return listPt(
    words.flatMap((word) => {
      const count = items.filter(word.matches).length
      return count > 0 ? [countLabel(count, word.one, word.many)] : []
    }),
  )
}

function turnLabel(items: ApiPendingItem[]): string {
  if (items.every((item) => item.kind === 'approval')) return 'Aprovar'
  if (items.every((item) => item.kind === 'note')) return 'Conferir'
  return 'Ver'
}

function buildAction(
  project: ApiProject,
  pendings: ApiPendings,
  viewer: BoardViewer,
  isDelayed: boolean,
): BoardAction | null {
  if (viewer.isTeam && pendings.limeira.length > 0) {
    const isOverdue = pendings.limeira.some((item) => item.dueOn !== null && isPast(item.dueOn))
    return {
      text: `Entregas pendentes: ${describe(pendings.limeira, DELIVERY_WORDS)}`,
      label: 'Ver',
      tone: 'turn',
      seal: isOverdue ? { tone: 'late', label: 'Prazo vencido' } : null,
    }
  }
  if (pendings.client.length === 0) return null

  const text = describe(pendings.client, TURN_WORDS)
  if (project.coordClient?.id !== viewer.id) {
    const who = project.coordClient?.name ?? 'coordenador a indicar'
    return { text: `Com ${who}: ${text}`, label: 'Ver', tone: 'info', seal: null }
  }
  const affectsDeadline = pendings.client.some((item) => item.kind === 'approval')
  const seal: BoardAction['seal'] = isDelayed
    ? { tone: 'late', label: 'Decisão pendente — projeto fora do prazo' }
    : { tone: 'ok', label: 'Decisão pendente — projeto no prazo' }
  return {
    text: `Sua vez: ${text}`,
    label: turnLabel(pendings.client),
    tone: 'turn',
    seal: affectsDeadline ? seal : null,
  }
}

function buildTags(
  project: ApiProject,
  pendings: ApiPendings,
  viewer: BoardViewer,
  state: { isDelayed: boolean; isPaused: boolean },
): BoardTag[] {
  const hasTurn = pendings.client.length > 0
  const decides = project.coordClient?.id === viewer.id
  const hasDeliveries = pendings.limeira.length > 0
  const isArchived = project.archived !== null
  const rules: [BoardTag, boolean][] = [
    ['deliveries', viewer.isTeam && hasDeliveries],
    ['client', viewer.isTeam && hasTurn],
    ['turn', !viewer.isTeam && hasTurn && decides],
    ['coordinator', !viewer.isTeam && hasTurn && !decides],
    ['limeira', !viewer.isTeam && hasDeliveries],
    ['paused', state.isPaused],
    ['late', state.isDelayed && !isArchived],
    ['archived', isArchived],
  ]
  return rules.filter(([, applies]) => applies).map(([tag]) => tag)
}

function statusLine(project: ApiProject, stageTitle: string): string {
  if (project.cancelled) return 'Cancelado'
  if (project.archived) return 'Arquivado'
  if (project.fullDeliveryAt) return 'Concluído — arquivos para baixar'
  return stageTitle
}

/** Only an overdue installment pauses a project, and the pending payment says which one. */
function pauseText(pendings: ApiPendings): string {
  const installment = pendings.client.find((item) => item.kind === 'payment')?.reference
  return installment ? `aguardando o pagamento da parcela ${installment}` : 'pagamento pendente'
}

/** The card shows the model only while the current stage is a model one. */
async function fetchLatestRevision(base: string, stage: Phase) {
  if (PHASE_INFO[stage].kind !== PHASE_KIND.model) return undefined
  const { data } = await http.get<ApiPhase[]>(`${base}/phases`)
  return data.find((item) => item.phase === stage)?.revisions.at(-1)
}

async function fetchBoardProject(
  project: ApiProject,
  viewer: BoardViewer,
  clientName: string,
): Promise<BoardProject> {
  const base = `/projects/${project.id}`
  const [{ data: schedule }, { data: pendings }] = await Promise.all([
    http.get<ApiSchedule>(`${base}/schedule`),
    http.get<ApiPendings>(`${base}/pendings`),
  ])

  const current =
    schedule.rows.find((row) => row.state === 'current') ??
    schedule.rows.find((row) => row.state === 'future') ??
    schedule.rows.at(-1)
  const last = schedule.rows.at(-1)
  const stage: Phase = current?.phase ?? PHASE.preliminary
  const stageTitle = PHASE_INFO[stage].title
  const isDelayed = (last?.delayDays ?? 0) > 0
  const isPaused = schedule.paused && !project.archived

  const revision = await fetchLatestRevision(base, stage)
  const thumbnail = revision?.thumbnailFileId

  const mine = viewer.isTeam ? pendings.limeira : pendings.client
  const decides = viewer.isTeam || project.coordClient?.id === viewer.id
  const deadlines = mine.flatMap((item) => (item.dueOn ? [item.dueOn] : [])).sort()

  const deliveries = viewer.isTeam ? pendings.limeira : []

  return {
    id: project.id,
    clientId: project.clientId,
    worksite: project.worksite,
    location: project.location,
    coordClientName: project.coordClient?.name ?? null,
    valueCents: project.valueCents ?? null,
    isArchived: project.archived !== null,
    isPaused,
    deliveryCount: deliveries.length,
    deliveryText: deliveries.length > 0 ? describe(deliveries, DELIVERY_WORDS) : null,
    stageTitle,
    statusLine: statusLine(project, stageTitle),
    hasModel: revision !== undefined,
    // "?ver=1" shows the file without counting it as a download.
    thumbnailUrl: thumbnail ? `${http.defaults.baseURL}/files/${thumbnail}?ver=1` : null,
    forecastEndOn: last?.forecastEndOn ?? '',
    isDelayed,
    pauseText: isPaused ? pauseText(pendings) : null,
    action: buildAction(project, pendings, viewer, isDelayed),
    tags: buildTags(project, pendings, viewer, { isDelayed, isPaused }),
    searchText: [
      project.id,
      project.worksite,
      project.location,
      clientName,
      project.coordLimeira.name,
      project.coordClient?.name,
    ].join(' '),
    mine: decides ? mine.length : 0,
    total: pendings.client.length,
    firstDueOn: deadlines[0] ?? NO_DEADLINE,
  }
}

async function fetchClientNames(viewer: BoardViewer): Promise<Map<string, string>> {
  if (!viewer.canListClients) return new Map()
  const clients = await fetchAllPages<{ id: string; tradeName: string }>('/clients')
  return new Map(clients.map((client) => [client.id, client.tradeName]))
}

/** `GET /projects` plus what each card shows, most urgent first. */
export async function fetchBoardProjects(viewer: BoardViewer): Promise<BoardProject[]> {
  const [projects, clientNames] = await Promise.all([
    fetchAllPages<ApiProject>('/projects'),
    fetchClientNames(viewer),
  ])
  const cards = await Promise.all(
    projects.map((project) =>
      fetchBoardProject(project, viewer, clientNames.get(project.clientId) ?? viewer.companyName),
    ),
  )
  return cards.sort(
    (a, b) => b.mine - a.mine || b.total - a.total || a.firstDueOn.localeCompare(b.firstDueOn),
  )
}
