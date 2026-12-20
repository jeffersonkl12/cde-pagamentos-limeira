import { useResource } from '@composables/resource.composable'
import { fetchProjects } from '@services/project.service'
import { fetchTasks } from '@services/task.service'
import type { Project } from '@typings/project.types'
import type { Task } from '@typings/task.types'
import { computed } from 'vue'

const noTasks: Task[] = []
const noProjects: Project[] = []

/** The home screen: what to do now (the most urgent task first) and the projects at a glance. */
export function useHomeTasks() {
  const { data: tasks, isFirstLoad, errorMessage, reload } = useResource(fetchTasks, noTasks)

  const nextTask = computed(() => tasks.value[0] ?? null)
  const otherTasks = computed(() => tasks.value.slice(1))

  return { nextTask, otherTasks, isFirstLoad, errorMessage, reload }
}

export function useHomeProjects() {
  const {
    data: projects,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(fetchProjects, noProjects)
  return { projects, isFirstLoad, errorMessage, reload }
}
