import { useResource } from '@composables/resource.composable'
import { fetchPendings, fetchProject } from '@services/project.service'
import { useProjectStore } from '@stores/project.store'
import type { Project } from '@typings/project.types'
import type { Pendings } from '@typings/task.types'
import { computed, type Ref } from 'vue'

const noPendings: Pendings = { client: [], limeira: [] }

/** Loads the project of the route into the shared store. Used once, by the project header. */
export function useProjectLoader(projectId: Ref<string>) {
  const store = useProjectStore()
  const resource = useResource<Project | null>(
    async () => {
      const project = await fetchProject(projectId.value)
      store.setProject(project)
      return project
    },
    null,
    [projectId],
  )
  const project = computed(() => (store.project?.id === projectId.value ? store.project : null))
  return {
    project,
    isFirstLoad: resource.isFirstLoad,
    errorMessage: resource.errorMessage,
    reload: resource.reload,
  }
}

/** The project already in the store, plus a way to refresh it after a change. */
export function useCurrentProject() {
  const store = useProjectStore()

  async function refreshProject(): Promise<void> {
    if (store.project) store.setProject(await fetchProject(store.project.id))
  }

  return {
    project: computed(() => store.project),
    revision: computed(() => store.revision),
    refreshProject,
  }
}

/** What is waiting on someone in this project; reloads whenever the project changes. */
export function useProjectPendings(projectId: Ref<string>) {
  const store = useProjectStore()
  const { data, isFirstLoad, errorMessage, reload } = useResource(
    () => fetchPendings(projectId.value),
    noPendings,
    [projectId, () => store.revision],
  )
  return { pendings: data, isFirstLoad, errorMessage, reload }
}
