import { useResource } from '@composables/resource.composable'
import { fetchProjects } from '@services/project.service'
import type { Project } from '@typings/project.types'
import { matchesText } from '@utils/format.utils'
import { getCurrentPhase } from '@utils/project.utils'
import { computed, ref } from 'vue'

export const PROJECT_FILTER = {
  active: 'active',
  done: 'done',
  cancelled: 'cancelled',
} as const
export type ProjectFilter = (typeof PROJECT_FILTER)[keyof typeof PROJECT_FILTER]

function matchesFilter(project: Project, filter: ProjectFilter): boolean {
  if (filter === PROJECT_FILTER.cancelled) return project.cancelled
  if (project.cancelled) return false
  const isDone = getCurrentPhase(project.phases) === null
  return filter === PROJECT_FILTER.done ? isDone : !isDone
}

const noProjects: Project[] = []

export function useProjectList() {
  const {
    data: projects,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(fetchProjects, noProjects)
  const query = ref('')
  const filter = ref<ProjectFilter>(PROJECT_FILTER.active)

  const visible = computed(() =>
    projects.value.filter(
      (project) =>
        matchesFilter(project, filter.value) &&
        matchesText(
          `${project.worksite} ${project.location} ${project.clientName} ${project.id}`,
          query.value,
        ),
    ),
  )

  const counts = computed(() => ({
    active: projects.value.filter((item) => matchesFilter(item, PROJECT_FILTER.active)).length,
    done: projects.value.filter((item) => matchesFilter(item, PROJECT_FILTER.done)).length,
    cancelled: projects.value.filter((item) => matchesFilter(item, PROJECT_FILTER.cancelled))
      .length,
  }))

  return { projects, visible, counts, query, filter, isFirstLoad, errorMessage, reload }
}
