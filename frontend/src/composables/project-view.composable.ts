import { useCurrentUser } from '@composables/current-user.composable'
import { useResource } from '@composables/resource.composable'
import { USER_ROLE } from '@constants/access.constants'
import {
  buildBanners,
  buildContact,
  buildDelivery,
  buildHero,
  buildLog,
  buildPendingBoxes,
  buildStageItems,
  initialStage,
  logAsText,
  stageKeyOf,
} from '@services/project-overview.service'
import { buildReplanning, buildSchedule } from '@services/project-schedule.service'
import { buildStageContent } from '@services/project-stage.service'
import { fetchProjectBundle } from '@services/project-view.service'
import type { ProjectBundle, ProjectViewer, StageKey } from '@typings/project-view.types'
import { useObjectUrl } from '@vueuse/core'
import { computed, ref, watch } from 'vue'

const RECENT_LOG_LINES = 15

export type LogFilter = 'all' | 'limeira' | 'client'

/** One project, ready to draw. The stage comes from the address, when it names one. */
export function useProjectView(projectId: () => string, routeStage: () => string | undefined) {
  const { me, isTeam } = useCurrentUser()
  const viewer = computed<ProjectViewer>(() => ({
    id: me.value?.id ?? '',
    isTeam: isTeam.value,
    isMaster: isTeam.value && me.value?.role === USER_ROLE.master,
  }))

  const none = null as ProjectBundle | null
  const { data, isLoading, errorMessage, reload } = useResource(
    () => fetchProjectBundle(projectId()),
    none,
    [projectId],
  )
  // While another project loads, the previous one must not stay under the new address.
  const bundle = computed(() => (data.value?.project.id === projectId() ? data.value : null))

  const stage = computed<StageKey>(() => {
    const fromAddress = stageKeyOf(routeStage() ?? null)
    if (fromAddress) return fromAddress
    return bundle.value ? initialStage(bundle.value) : 'preliminary'
  })
  const revision = ref<string | null>(null)
  watch([projectId, stage], () => {
    revision.value = null
  })

  const view = computed(() => {
    const current = bundle.value
    if (!current) return null
    const person = viewer.value
    return {
      hero: buildHero(current, person),
      banners: buildBanners(current, person),
      delivery: buildDelivery(current),
      pendingBoxes: buildPendingBoxes(current, person),
      stages: buildStageItems(current, person),
      stage: buildStageContent(current, person, stage.value, revision.value),
      schedule: buildSchedule(current),
      replanning: buildReplanning(current, person),
      contact: buildContact(current, person),
      log: buildLog(current, person),
      canCancel: person.isMaster && !current.project.cancelled && !current.project.archived,
    }
  })

  const logFilter = ref<LogFilter>('all')
  const logLines = computed(() =>
    (view.value?.log ?? []).filter(
      (line) => logFilter.value === 'all' || line.side === logFilter.value,
    ),
  )
  const recentLogLines = computed(() => logLines.value.slice(0, RECENT_LOG_LINES))
  const logFileUrl = useObjectUrl(
    computed(() => new Blob([logAsText(view.value?.log ?? [])], { type: 'text/plain' })),
  )

  return {
    view,
    bundle,
    viewer,
    userName: computed(() => me.value?.name ?? ''),
    isTeam,
    isLoading: computed(() => isLoading.value && !bundle.value),
    errorMessage: computed(() => (bundle.value ? null : errorMessage.value)),
    reload,
    revision,
    logFilter,
    logLines,
    recentLogLines,
    logFileUrl,
  }
}
