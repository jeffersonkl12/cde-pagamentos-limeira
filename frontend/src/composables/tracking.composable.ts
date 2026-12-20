import { useResource } from '@composables/resource.composable'
import type { Phase } from '@constants/phase.constants'
import { fetchProjects, fetchSchedule } from '@services/project.service'
import type { Project, Schedule } from '@typings/project.types'
import { getCurrentPhase } from '@utils/project.utils'

export interface TrackingRow {
  project: Project
  currentPhase: Phase | null
  progressPercent: number
  plannedPercent: number
  delayDays: number
  endForecastOn: string
}

function toRow(project: Project, schedule: Schedule): TrackingRow {
  return {
    project,
    currentPhase: getCurrentPhase(project.phases),
    progressPercent: schedule.progressPercent,
    plannedPercent: schedule.plannedPercent,
    delayDays: schedule.delayDays,
    endForecastOn: schedule.endForecastOn,
  }
}

async function loadRows(): Promise<TrackingRow[]> {
  const projects = (await fetchProjects()).filter((item) => !item.cancelled && !item.archived)
  const schedules = await Promise.all(projects.map((item) => fetchSchedule(item.id)))
  return projects
    .map((project, index) => {
      const schedule = schedules[index]
      return schedule ? toRow(project, schedule) : null
    })
    .filter((row): row is TrackingRow => row !== null)
}

const noRows: TrackingRow[] = []

/** Every running project with how far it is, how far it should be and the forecast delay. */
export function useTracking() {
  const { data, isFirstLoad, errorMessage, reload } = useResource(loadRows, noRows)
  return { rows: data, isFirstLoad, errorMessage, reload }
}
