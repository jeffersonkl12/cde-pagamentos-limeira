import type { ProjectRole } from '@constants/access.constants'
import type { Discipline, Phase, PhaseStatus, Plan } from '@constants/phase.constants'

export interface ProjectStage {
  phase: Phase
  startOn: string
  endOn: string
  realStartOn: string | null
  realEndOn: string | null
}

export interface ProjectAssignment {
  userId: string
  role: ProjectRole
}

/** `ProjectResponse`. */
export interface Project {
  id: string
  clientId: string
  clientName: string
  proposalId: string
  worksite: string
  location: string
  plan: Plan
  areaM2: number
  startOn: string
  valueCents: number | null
  coordLimeira: { id: string; name: string } | null
  coordClient: { id: string; name: string } | null
  assignments: ProjectAssignment[]
  responsibles: Record<Discipline, string>
  cancelled: boolean
  archived: boolean
  stages: ProjectStage[]
  phases: PhaseSummary[]
  thumbnailUrl: string | null
}

export interface ScheduleStage extends ProjectStage {
  status: 'done' | 'current' | 'upcoming'
  forecastEndOn: string
  delayDays: number
}

export interface CurvePoint {
  on: string
  planned: number
  actual: number | null
  projection: number | null
}

/** Planned × actual × forecast (`GET /projects/{id}/schedule`, typed by hand: the OpenAPI leaves it empty). */
export interface Schedule {
  stages: ScheduleStage[]
  progressPercent: number
  plannedPercent: number
  endPlannedOn: string
  endForecastOn: string
  delayDays: number
  curve: CurvePoint[]
}

export interface LogEntry {
  id: string
  at: string
  kind: 'permission' | 'decision' | 'publication' | 'note' | 'schedule' | 'payment' | 'start'
  text: string
  actor: string
}

export interface Replanning {
  id: string
  projectId: string
  status: 'proposed' | 'approved' | 'refused'
  reason: string
  proposedAt: string
  decisionDueOn: string
  endBefore: string
  endAfter: string
  asksAcknowledgement: boolean
  answer: string
}

export interface PhaseSummary {
  phase: Phase
  status: PhaseStatus
  approvedAt: string | null
}
