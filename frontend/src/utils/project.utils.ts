import { PHASE_ORDER, PHASE_STATUS, type Phase } from '@constants/phase.constants'
import type { PhaseSummary } from '@typings/project.types'

export type TrailState = 'done' | 'current' | 'upcoming'

export function getTrailState(summary: PhaseSummary | undefined): TrailState {
  if (!summary) return 'upcoming'
  if (summary.status === PHASE_STATUS.approved) return 'done'
  if (summary.status === PHASE_STATUS.unavailable) return 'upcoming'
  return 'current'
}

/** The phase the project is in now: the first one that is not approved yet. */
export function getCurrentPhase(phases: PhaseSummary[]): Phase | null {
  for (const phase of PHASE_ORDER) {
    const summary = phases.find((item) => item.phase === phase)
    if (summary && summary.status !== PHASE_STATUS.approved) return phase
  }
  return null
}

export function getProgressPercent(phases: PhaseSummary[]): number {
  const done = phases.filter((item) => item.status === PHASE_STATUS.approved).length
  return Math.round((done / PHASE_ORDER.length) * 100)
}
