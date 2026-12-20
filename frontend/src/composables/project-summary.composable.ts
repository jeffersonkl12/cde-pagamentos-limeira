import { useResource } from '@composables/resource.composable'
import { fetchProjectLog } from '@services/project.service'
import { useProjectStore } from '@stores/project.store'
import type { LogEntry } from '@typings/project.types'
import type { Ref } from 'vue'

const noEntries: LogEntry[] = []

/** The latest things that happened in the project, newest first. */
export function useProjectLog(projectId: Ref<string>) {
  const store = useProjectStore()
  const { data, isFirstLoad, errorMessage, reload } = useResource(
    () => fetchProjectLog(projectId.value),
    noEntries,
    [projectId, () => store.revision],
  )
  return { entries: data, isFirstLoad, errorMessage, reload }
}
