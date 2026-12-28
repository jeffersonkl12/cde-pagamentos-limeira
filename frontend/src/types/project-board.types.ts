import type { Phase, Plan } from '@constants/phase.constants'

/** The parts of `ProjectResponse` the board reads. */
export interface ApiProject {
  id: string
  clientId: string
  worksite: string
  location: string
  plan: Plan
  coordLimeira: { id: string; name: string }
  coordClient: { id: string; name: string } | null
  cancelled: object | null
  archived: object | null
  fullDeliveryAt: string | null
}

/** `GET /projects/{id}/schedule` (typed by hand: the OpenAPI leaves it empty). */
export interface ApiSchedule {
  rows: {
    phase: Phase
    state: 'done' | 'current' | 'future'
    forecastEndOn: string
    delayDays: number
  }[]
  paused: boolean
}

export interface ApiPendingItem {
  kind: string
  phase: Phase | null
  reference: string | null
  dueOn: string | null
}

/** `GET /projects/{id}/pendings`: whose turn it is, worked out by the api. */
export interface ApiPendings {
  client: ApiPendingItem[]
  limeira: ApiPendingItem[]
}

/** The parts of `GET /projects/{id}/phases` the board reads. */
export interface ApiPhase {
  phase: Phase
  revisions: { thumbnailFileId: string | null }[]
}

export interface BoardViewer {
  id: string
  isTeam: boolean
  /** Only who manages clients may ask the api for their names. */
  canListClients: boolean
  companyName: string
}

export type BoardTag =
  | 'deliveries'
  | 'client'
  | 'turn'
  | 'coordinator'
  | 'limeira'
  | 'paused'
  | 'late'
  | 'archived'

/** The strip under a card: what waits for someone and how to get there. */
export interface BoardAction {
  text: string
  label: string
  tone: 'turn' | 'info'
  seal: { tone: 'late' | 'ok'; label: string } | null
}

export interface BoardProject {
  id: string
  worksite: string
  stageTitle: string
  statusLine: string
  hasModel: boolean
  thumbnailUrl: string | null
  forecastEndOn: string
  isDelayed: boolean
  pauseText: string | null
  action: BoardAction | null
  tags: BoardTag[]
  searchText: string
  /** Sorting: what waits for the viewer, then everything pending, then the closest deadline. */
  mine: number
  total: number
  firstDueOn: string
}
