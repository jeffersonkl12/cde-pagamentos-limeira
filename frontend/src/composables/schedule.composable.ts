import { useResource } from '@composables/resource.composable'
import { fetchSchedule } from '@services/project.service'
import { useProjectStore } from '@stores/project.store'
import type { Schedule } from '@typings/project.types'
import type { Ref } from 'vue'

export function useSchedule(projectId: Ref<string>) {
  const store = useProjectStore()
  const { data, isFirstLoad, errorMessage, reload } = useResource<Schedule | null>(
    () => fetchSchedule(projectId.value),
    null,
    [projectId, () => store.revision],
  )
  return { schedule: data, isFirstLoad, errorMessage, reload }
}
