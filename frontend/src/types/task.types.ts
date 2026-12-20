import type { Phase } from '@constants/phase.constants'
import type { PendingKind } from '@constants/status.constants'

/**
 * One thing somebody must do next, written in plain words with the place to do it.
 * The home screen lists them; a project lists the ones that belong to it (`GET /projects/{id}/pendings`).
 */
export interface Task {
  id: string
  kind: PendingKind
  title: string
  context: string
  detail: string
  dueOn: string | null
  overdue: boolean
  path: string
  actionLabel: string
  projectId: string | null
  phase: Phase | null
}

export interface Pendings {
  client: Task[]
  limeira: Task[]
}
